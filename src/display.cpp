#include "display.h"
#include "pmx.h"
#include <FastLED.h>
#include <SD.h>

struct Animation {
  uint16_t id;
  uint16_t timing;
  uint8_t frameAmount;
  File file;
  int currentFrameIndex;
};

static CRGB leds[NUM_LEDS];
static File gallery;
static Animation currentAnimation;

static File openNextGalleryFile() {
  bool rewound = false;
  while (true) {
    File entry = gallery.openNextFile();
    if (!entry) {
      if (rewound) {
        return File();
      }
      gallery.rewindDirectory();
      rewound = true;
      continue;
    }

    const char *name = entry.name();
    if (entry.isDirectory() || name == nullptr || name[0] == '.') {
      entry.close();
      continue;
    }

    return entry;
  }
}

static bool loadFrame(int frameIndex) {
  if (!currentAnimation.file) {
    Serial.println(F("No file to load frame from!"));
    return false;
  }

  if (frameIndex < 0 || frameIndex >= currentAnimation.frameAmount) {
    Serial.println(F("Requested frame index is out of range!"));
    return false;
  }

  uint32_t offset = (uint32_t)PMX_HEADER_SIZE + (uint32_t)frameIndex * (uint32_t)PMX_FRAME_BYTES;
  if (!currentAnimation.file.seek(offset)) {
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

static bool loadAnimation(File file) {
  displayReleaseActive();

  uint8_t hdr[PMX_HEADER_SIZE];
  file.seek(0);
  if (file.read(hdr, PMX_HEADER_SIZE) != PMX_HEADER_SIZE) {
    Serial.println(F("Failed to read PMX1 header"));
    file.close();
    return false;
  }

  PmxHeader meta;
  if (!parsePmxHeader(hdr, (size_t)file.size(), meta)) {
    Serial.println(F("Invalid PMX1 animation file"));
    file.close();
    return false;
  }

  currentAnimation.id = meta.id;
  currentAnimation.timing = (meta.timing == 0) ? 100 : meta.timing;
  currentAnimation.frameAmount = meta.frameAmount;
  currentAnimation.file = file;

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

void displayInit() {
  FastLED.addLeds<MATRIX_LED_TYPE, DATA_PIN, MATRIX_COLOR_ORDER>(leds, NUM_LEDS);
  FastLED.setBrightness(BRIGHTNESS);
  displayClear();
}

void displayClear() {
  FastLED.clear();
  FastLED.show();
}

bool displayInitGallery() {
  gallery = SD.open("/gallery");
  if (!gallery) {
    Serial.println(F("Please create the /gallery directory on the sd card"));
    return false;
  }

  File selectedFile = openNextGalleryFile();
  if (!selectedFile) {
    Serial.println(F("You have to at least have one animation in the /gallery directory"));
    return false;
  }

  return loadAnimation(selectedFile);
}

void displayUpdate() {
  if (currentAnimation.frameAmount <= 1 || !currentAnimation.file) {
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
  File selectedFile = openNextGalleryFile();
  if (!selectedFile) {
    Serial.println(F("No valid animation found in /gallery"));
    return;
  }

  Serial.print(F("Selected file: "));
  Serial.println(selectedFile.name());
  loadAnimation(selectedFile);
}

bool displayHasActiveAnimation() {
  return (bool)currentAnimation.file;
}

uint16_t displayActiveId() {
  return currentAnimation.id;
}

void displayReleaseActive() {
  if (currentAnimation.file) {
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

  File file = SD.open(path.c_str());
  if (!file) {
    return false;
  }
  return loadAnimation(file);
}

void displayRecoverAfterRemoval() {
  if (gallery) {
    gallery.rewindDirectory();
    File nextFile = openNextGalleryFile();
    if (nextFile) {
      loadAnimation(nextFile);
      return;
    }
  }
  displayClear();
}
