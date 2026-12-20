#include "display.h"
#include "pmx.h"
#include "storage.h"
#include <FastLED.h>

struct Animation {
  uint16_t id;
  uint16_t timing;
  uint8_t frameAmount;
  FsFile file;
  int currentFrameIndex;
};

static CRGB leds[NUM_LEDS];
static Animation currentAnimation;
static uint8_t currentBrightness = BRIGHTNESS;
static bool liveModeActive = false;
static unsigned long liveStartMs = 0;
static unsigned long liveTtlMs = 0;

static uint16_t findNextGalleryId(uint16_t afterId) {
  FsFile dir;
  if (!dir.open("/gallery", O_RDONLY) || !dir.isDir()) {
    dir.close();
    return 0;
  }

  uint16_t minId = 0;
  uint16_t nextId = 0;
  uint8_t seenIds[32] = {0};

  FsFile entry;
  for (int scanned = 0; scanned < MAX_GALLERY_SCAN_ENTRIES && entry.openNext(&dir, O_RDONLY); scanned++) {
    char name[64];
    name[0] = '\0';
    entry.getName(name, sizeof(name));

    if (!entry.isDir() && !entry.isHidden() && name[0] != '\0') {
      int parsedId = 0;
      if (parsePositiveId(String(name), parsedId) && parsedId <= 0xFFFF) {
        if (parsedId <= 255) {
          uint8_t byteIdx = (uint8_t)(parsedId >> 3);
          uint8_t bitMask = (uint8_t)(1u << (parsedId & 7));
          if (seenIds[byteIdx] & bitMask) {
            Serial.println(F("Warning: duplicate entry detected in /gallery (check SD filesystem)"));
            entry.close();
            break;
          }
          seenIds[byteIdx] |= bitMask;
        }
        uint16_t id = (uint16_t)parsedId;
        if (minId == 0 || id < minId) {
          minId = id;
        }
        if (id > afterId && (nextId == 0 || id < nextId)) {
          nextId = id;
        }
      }
    }
    entry.close();
  }
  dir.close();

  return (nextId != 0) ? nextId : minId;
}

static bool loadFrame(int frameIndex) {
  if (!currentAnimation.file.isOpen()) {
    Serial.println(F("No file to load frame from!"));
    return false;
  }

  if (frameIndex < 0 || frameIndex >= currentAnimation.frameAmount) {
    Serial.println(F("Requested frame index is out of range!"));
    return false;
  }

  uint32_t offset = (uint32_t)PMX_HEADER_SIZE + (uint32_t)frameIndex * (uint32_t)PMX_FRAME_BYTES;
  if (!currentAnimation.file.seekSet(offset)) {
    Serial.println(F("Failed to seek to frame offset!"));
    return false;
  }

  uint8_t rowBuf[COLS * 3];
  for (int row = 0; row < ROWS; row++) {
    int bytesRead = currentAnimation.file.read(rowBuf, sizeof(rowBuf));
    if (bytesRead != (int)sizeof(rowBuf)) {
      Serial.println(F("Short read while loading frame!"));
      return false;
    }

    int rowOffset = row * COLS;
    for (int col = 0; col < COLS; col++) {
      int ledCol = (row % 2 == 0) ? col : (COLS - col - 1);
      int idx = col * 3;
      leds[rowOffset + ledCol] = CRGB(rowBuf[idx], rowBuf[idx + 1], rowBuf[idx + 2]);
    }
  }

  FastLED.show();
  return true;
}

static bool loadNextValidAnimation(uint16_t startId) {
  uint16_t cursor = startId;
  uint16_t firstTried = 0;

  for (int attempt = 0; attempt < 256; attempt++) {
    uint16_t candidate = findNextGalleryId(cursor);
    if (candidate == 0 || (firstTried != 0 && candidate == firstTried)) {
      break;
    }
    if (firstTried == 0) {
      firstTried = candidate;
    }

    Serial.print(F("Selected file: "));
    Serial.println(candidate);

    if (displayLoadById(candidate)) {
      return true;
    }
    cursor = candidate;
  }

  return false;
}

void displayInit() {
  FastLED.addLeds<MATRIX_LED_TYPE, DATA_PIN, MATRIX_COLOR_ORDER>(leds, NUM_LEDS);
  currentBrightness = BRIGHTNESS;
  FastLED.setBrightness(currentBrightness);
  displayClear();
}

void displayClear() {
  FastLED.clear();
  FastLED.show();
}

bool displayInitGallery() {
  if (!sd.exists("/gallery")) {
    Serial.println(F("Please create the /gallery directory on the sd card"));
    return false;
  }

  if (!loadNextValidAnimation(0)) {
    Serial.println(F("You have to at least have one animation in the /gallery directory"));
    return false;
  }

  return true;
}

void displayUpdate() {
  if (liveModeActive) {
    if (liveTtlMs > 0 && (millis() - liveStartMs) >= liveTtlMs) {
      displayStopLive();
    }
    return;
  }

  if (currentBrightness == 0 || currentAnimation.frameAmount <= 1 || !currentAnimation.file.isOpen()) {
    return;
  }

  unsigned long timing = (currentAnimation.timing > 0) ? (unsigned long)currentAnimation.timing : 100UL;
  int frameIndex = (int)((millis() / timing) % (unsigned long)currentAnimation.frameAmount);

  if (frameIndex != currentAnimation.currentFrameIndex) {
    currentAnimation.currentFrameIndex = frameIndex;
    loadFrame(frameIndex);
  }
}

void displayNextAnimation() {
  uint16_t startId = displayHasActiveAnimation() ? displayActiveId() : 0;
  if (!loadNextValidAnimation(startId)) {
    Serial.println(F("No valid animation found in /gallery"));
  }
}

bool displayHasActiveAnimation() {
  return currentAnimation.file.isOpen();
}

uint16_t displayActiveId() {
  return currentAnimation.id;
}

void displayReleaseActive() {
  if (currentAnimation.file.isOpen()) {
    currentAnimation.file.close();
  }
  currentAnimation.id = 0;
  currentAnimation.timing = 0;
  currentAnimation.frameAmount = 0;
  currentAnimation.currentFrameIndex = -1;
}

bool displayLoadById(uint16_t id) {
  String path = String("/gallery/");
  path.concat(id);

  FsFile probe;
  if (!probe.open(path.c_str(), O_RDONLY) || probe.isDir()) {
    probe.close();
    return false;
  }

  uint8_t hdr[PMX_HEADER_SIZE];
  if (probe.read(hdr, PMX_HEADER_SIZE) != (int)PMX_HEADER_SIZE) {
    Serial.println(F("Failed to read PMX1 header"));
    probe.close();
    return false;
  }

  PmxHeader meta;
  if (!parsePmxHeader(hdr, (size_t)probe.fileSize(), meta)) {
    Serial.println(F("Invalid PMX1 animation file"));
    probe.close();
    return false;
  }
  probe.close();

  displayReleaseActive();
  liveModeActive = false;
  liveTtlMs = 0;
  if (!currentAnimation.file.open(path.c_str(), O_RDONLY)) {
    Serial.println(F("Failed to reopen PMX1 animation file"));
    return false;
  }

  currentAnimation.id = meta.id;
  currentAnimation.timing = (meta.timing == 0) ? 100 : meta.timing;
  currentAnimation.frameAmount = meta.frameAmount;

  Serial.print(F("Loaded PMX1 animation id="));
  Serial.print(currentAnimation.id);
  Serial.print(F(" frames="));
  Serial.print(currentAnimation.frameAmount);
  Serial.print(F(" timing="));
  Serial.println(currentAnimation.timing);

  if (loadFrame(0)) {
    currentAnimation.currentFrameIndex = 0;
  }
  return true;
}

void displayRecoverAfterRemoval() {
  if (!loadNextValidAnimation(0)) {
    displayClear();
  }
}

uint8_t displayGetBrightness() {
  return currentBrightness;
}

void displaySetBrightness(uint8_t value) {
  bool wakingUp = (currentBrightness == 0 && value > 0);
  currentBrightness = value;
  FastLED.setBrightness(currentBrightness);

  if (wakingUp && !liveModeActive && currentAnimation.file.isOpen()) {
    int idx = (currentAnimation.currentFrameIndex >= 0) ? currentAnimation.currentFrameIndex : 0;
    loadFrame(idx);
    return;
  }
  FastLED.show();
}

void displayShowLiveFrame(const uint8_t rgb[PMX_FRAME_BYTES], unsigned long ttlSeconds) {
  for (int row = 0; row < ROWS; row++) {
    int rowOffset = row * COLS;
    for (int col = 0; col < COLS; col++) {
      int ledCol = (row % 2 == 0) ? col : (COLS - col - 1);
      int idx = (rowOffset + col) * 3;
      leds[rowOffset + ledCol] = CRGB(rgb[idx], rgb[idx + 1], rgb[idx + 2]);
    }
  }

  liveModeActive = true;
  liveStartMs = millis();
  if (ttlSeconds > 0) {
    unsigned long capped = (ttlSeconds > 86400UL) ? 86400UL : ttlSeconds;
    liveTtlMs = capped * 1000UL;
  } else {
    liveTtlMs = 0UL;
  }

  FastLED.show();
}

void displayStopLive() {
  if (!liveModeActive) {
    return;
  }
  liveModeActive = false;
  liveTtlMs = 0UL;

  if (currentAnimation.file.isOpen()) {
    if (currentBrightness > 0) {
      int idx = currentAnimation.currentFrameIndex;
      if (idx < 0 || idx >= currentAnimation.frameAmount) {
        idx = 0;
      }
      currentAnimation.currentFrameIndex = idx;
      loadFrame(idx);
    } else {
      displayClear();
    }
  }
}

bool displayIsLive() {
  return liveModeActive;
}

static const uint16_t WIFI_LAYER_0[ROWS] = {
  0x0000, 0x0000, 0x0000, 0x0000,
  0x0000, 0x0000, 0x0000, 0x0000,
  0x0000, 0x0000, 0x0000, 0x0000,
  0x0000, 0x0180, 0x0180, 0x0000,
};

static const uint16_t WIFI_LAYER_1[ROWS] = {
  0x0000, 0x0000, 0x0000, 0x0000,
  0x0000, 0x0000, 0x0000, 0x0000,
  0x0000, 0x0000, 0x03C0, 0x0420,
  0x0000, 0x0000, 0x0000, 0x0000,
};

static const uint16_t WIFI_LAYER_2[ROWS] = {
  0x0000, 0x0000, 0x0000, 0x0000,
  0x0000, 0x0000, 0x07E0, 0x1818,
  0x2004, 0x0000, 0x0000, 0x0000,
  0x0000, 0x0000, 0x0000, 0x0000,
};

static const uint16_t WIFI_LAYER_3[ROWS] = {
  0x0000, 0x0000, 0x0FF0, 0x300C,
  0x4002, 0x0000, 0x0000, 0x0000,
  0x0000, 0x0000, 0x0000, 0x0000,
  0x0000, 0x0000, 0x0000, 0x0000,
};

static const uint16_t *const WIFI_LAYERS[4] = {
  WIFI_LAYER_0,
  WIFI_LAYER_1,
  WIFI_LAYER_2,
  WIFI_LAYER_3,
};

static const uint16_t ERROR_X_MASK[ROWS] = {
  0x0000, 0x0000, 0x0000, 0x1818,
  0x0C30, 0x0660, 0x03C0, 0x0180,
  0x0180, 0x03C0, 0x0660, 0x0C30,
  0x1818, 0x0000, 0x0000, 0x0000,
};

static void setPixel(int row, int col, const CRGB &color) {
  int ledCol = (row % 2 == 0) ? col : (COLS - col - 1);
  leds[row * COLS + ledCol] = color;
}

static void drawBitmask(const uint16_t rows[ROWS], const CRGB &color) {
  for (int row = 0; row < ROWS; row++) {
    uint16_t bits = rows[row];
    for (int col = 0; col < COLS; col++) {
      if (bits & (1u << (15 - col))) {
        setPixel(row, col, color);
      }
    }
  }
}

void displayShowWifiConnecting(uint8_t step) {
  const uint8_t level = step % 4;
  const CRGB activeColor(0, 140, 255);
  const CRGB dimColor(0, 12, 32);

  FastLED.clear();
  for (uint8_t layer = 0; layer < 4; layer++) {
    drawBitmask(WIFI_LAYERS[layer], (layer <= level) ? activeColor : dimColor);
  }
  FastLED.show();
}

void displayShowWifiConnected() {
  const CRGB okColor(0, 220, 80);

  FastLED.clear();
  for (uint8_t layer = 0; layer < 4; layer++) {
    drawBitmask(WIFI_LAYERS[layer], okColor);
  }
  FastLED.show();
}

void displayShowWifiError() {
  const CRGB errColor(220, 20, 20);

  FastLED.clear();
  for (uint8_t layer = 0; layer < 4; layer++) {
    drawBitmask(WIFI_LAYERS[layer], errColor);
  }
  FastLED.show();
}

void displayShowError() {
  FastLED.clear();
  drawBitmask(ERROR_X_MASK, CRGB(220, 20, 20));
  FastLED.show();
}
