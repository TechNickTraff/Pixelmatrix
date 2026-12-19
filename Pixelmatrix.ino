#include <SD.h>
#include <FastLED.h>
#include <SPI.h>
#include <WiFiNINA.h>
#include <WiFiClient.h>
#include <WiFiServer.h>
#include "secrets.h"

#define DATA_PIN 6    // Digital Pin 6
#define BUTTON_PIN 2  // Digital Pin 2
#define SD_CS_PIN 4   // Digital Pin 4
#define NUM_LEDS 256
#define BRIGHTNESS 255
#define LED_TYPE WS2815
#define COLOR_ORDER GRB
#define COLS 16
#define ROWS (NUM_LEDS / COLS)

#define PMX_HEADER_SIZE 48
#define PMX_FRAME_BYTES (NUM_LEDS * 3)
#define PMX_MAX_FILE_SIZE (PMX_HEADER_SIZE + 255UL * PMX_FRAME_BYTES)

const uint8_t PMX_MAGIC[4] = {'P', 'M', 'X', '1'};
const unsigned long READ_TIMEOUT_MS = 5000;

CRGB leds[NUM_LEDS];

volatile bool buttonPressed = false;
unsigned long lastDebounceTime = 0;
const unsigned long DEBOUNCE_MS = 250;
File gallery;

char ssid[] = SSID;
char pass[] = PASSWORD;

int status = WL_IDLE_STATUS;
WiFiServer server(80);

struct Request {
  String method;
  String path;
  String query;
  size_t contentLength;
};

struct Animation {
  uint16_t id;
  uint16_t timing;
  uint8_t frame_amount;
  File file;  // Keep reference to the open file
  int currentFrameIndex;
};

Animation current_animation;

uint16_t readU16LE(const uint8_t *buf) {
  return (uint16_t)buf[0] | ((uint16_t)buf[1] << 8);
}

bool parsePmxHeader(const uint8_t *hdr, size_t totalSize, uint16_t &id, uint16_t &timing, uint8_t &frameAmount) {
  if (memcmp(hdr, PMX_MAGIC, 4) != 0) {
    return false;
  }

  id = readU16LE(hdr + 4);
  timing = readU16LE(hdr + 6);
  frameAmount = hdr[8];
  uint8_t cols = hdr[9];
  uint8_t rows = hdr[10];

  if (id == 0 || frameAmount == 0 || cols != COLS || rows != ROWS) {
    return false;
  }

  size_t expectedSize = (size_t)PMX_HEADER_SIZE + (size_t)frameAmount * (size_t)PMX_FRAME_BYTES;
  if (totalSize != expectedSize) {
    return false;
  }

  return true;
}

void resetCurrentAnimation() {
  if (current_animation.file) {
    current_animation.file.close();
  }
  current_animation.id = 0;
  current_animation.timing = 0;
  current_animation.frame_amount = 0;
  current_animation.currentFrameIndex = -1;
}

File openNextGalleryFile() {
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

void buttonToggled() {
  buttonPressed = true;
}

void setup() {
  ////// LED STRIP
  delay(3000);  // power-up safety delay
  Serial.begin(115200);

  #ifdef DEBUG_SERIAL
  while (!Serial);  // Wait for serial port to connect
  #endif

  FastLED.addLeds<LED_TYPE, DATA_PIN, COLOR_ORDER>(leds, NUM_LEDS);
  FastLED.setBrightness(BRIGHTNESS);
  FastLED.clear();
  FastLED.show();
  ////// End LED STRIP

  ///// Action Button Interrupt
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BUTTON_PIN), buttonToggled, FALLING);
  //// End Action Button

  ////// WIFI
  if (WiFi.status() == WL_NO_MODULE) {
    Serial.println(F("Communication with WiFi module failed!"));
    while (true)
      ;
  }

  String fv = WiFi.firmwareVersion();
  if (fv < WIFI_FIRMWARE_LATEST_VERSION) {
    Serial.println(F("Please upgrade the firmware"));
  }

  while (status != WL_CONNECTED) {
    Serial.print(F("Attempting to connect to Network named: "));
    Serial.println(ssid);

    status = WiFi.begin(ssid, pass);
    delay(10000); // Slow WiFi Module >.<
  }
  server.begin();
  printWifiStatus();
  /////// END WIFI

  /////// SD
  if (!SD.begin(SD_CS_PIN)) {
    Serial.println(F("SD init failed!"));
    while (true)
      ;
  }

  gallery = SD.open("/gallery");
  if (gallery) {
    File selectedFile = openNextGalleryFile();
    if (!selectedFile) {
      Serial.println(F("You have to at least have one animation in the /gallery directory"));
      while (true)
        ;
    }
    loadAnimation(selectedFile);
  } else {
    Serial.println(F("Please create the /gallery directory on the sd card"));
    while (true)
      ;
  }
  /////// END SD
}

void drawAnimation(Animation &animation) {
  if (animation.frame_amount <= 1 || !animation.file) {
    return;
  }

  unsigned long timing = (animation.timing > 0) ? (unsigned long)animation.timing : 100UL;
  int frameIndex = (int)((millis() / timing) % (unsigned long)animation.frame_amount);

  // Only reload and redraw when the frame actually changes
  if (frameIndex != animation.currentFrameIndex) {
    animation.currentFrameIndex = frameIndex;
    loadFrame(frameIndex);
  }
}

bool loadFrame(int frameIndex) {
  if (!current_animation.file) {
    Serial.println(F("No file to load frame from!"));
    return false;
  }

  if (frameIndex < 0 || frameIndex >= current_animation.frame_amount) {
    Serial.println(F("Requested frame index is out of range!"));
    return false;
  }

  uint32_t offset = (uint32_t)PMX_HEADER_SIZE + (uint32_t)frameIndex * (uint32_t)PMX_FRAME_BYTES;
  if (!current_animation.file.seek(offset)) {
    Serial.println(F("Failed to seek to frame offset!"));
    return false;
  }

  uint8_t rowBuf[COLS * 3];
  for (int row = 0; row < ROWS; row++) {
    int bytesRead = current_animation.file.read(rowBuf, sizeof(rowBuf));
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

void selectNextAnimation() {
  File selectedFile = openNextGalleryFile();
  if (!selectedFile) {
    Serial.println(F("No valid animation found in /gallery"));
    return;
  }
  Serial.print(F("Selected file: "));
  Serial.println(selectedFile.name());

  loadAnimation(selectedFile);
}

void loadAnimation(File file) {
  resetCurrentAnimation();

  uint8_t hdr[PMX_HEADER_SIZE];
  file.seek(0);
  if (file.read(hdr, PMX_HEADER_SIZE) != PMX_HEADER_SIZE) {
    Serial.println(F("Failed to read PMX1 header"));
    file.close();
    return;
  }

  uint16_t id = 0;
  uint16_t timing = 0;
  uint8_t frameAmount = 0;
  if (!parsePmxHeader(hdr, (size_t)file.size(), id, timing, frameAmount)) {
    Serial.println(F("Invalid PMX1 animation file"));
    file.close();
    return;
  }

  current_animation.id = id;
  current_animation.timing = (timing == 0) ? 100 : timing;
  current_animation.frame_amount = frameAmount;
  current_animation.file = file;

  Serial.print(F("Loaded PMX1 animation id="));
  Serial.print(current_animation.id);
  Serial.print(F(" frames="));
  Serial.print(current_animation.frame_amount);
  Serial.print(F(" timing="));
  Serial.println(current_animation.timing);

  if (loadFrame(0)) {
    current_animation.currentFrameIndex = 0;
  }
}

void loop() {
  if (buttonPressed) {
    buttonPressed = false;
    unsigned long now = millis();
    if (now - lastDebounceTime >= DEBOUNCE_MS) {
      lastDebounceTime = now;
      selectNextAnimation();
    }
  }

  drawAnimation(current_animation);

  WiFiClient client = server.available();
  if (client) {
    Serial.println(F("request detected"));
    if (client.available()) {
      Request request = parseRequest(client);
      handleRequest(request, client);
    }
    delay(1); // Slow WiFi safety delay >.<
    client.stop();
    Serial.println(F("request closed"));
  }
}

const __FlashStringHelper *httpStatusText(int code) {
  switch (code) {
    case 400: return F("Bad Request");
    case 404: return F("Not Found");
    case 500: return F("Internal Server Error");
    default: return F("Error");
  }
}

void sendError(int errorCode, WiFiClient &client) {
  printHeader(client, errorCode, httpStatusText(errorCode), "", 0, nullptr);
}

void printHeader(WiFiClient &client, int code, const __FlashStringHelper *status, const String &type, long contentLength, const char *cacheControl) {
  client.print(F("HTTP/1.1 "));
  client.print(code);
  client.print(' ');
  client.println(status);
  client.println(F("Access-Control-Allow-Origin: *"));
  client.println(F("Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS"));
  client.println(F("Access-Control-Allow-Headers: Content-Type"));
  client.println(F("Connection: close"));
  if (type.length() > 0) {
    client.print(F("Content-Type: "));
    client.println(type);
  }
  if (contentLength >= 0) {
    client.print(F("Content-Length: "));
    client.println(contentLength);
  }
  if (cacheControl != nullptr) {
    client.print(F("Cache-Control: "));
    client.println(cacheControl);
  }
  client.println();
}

size_t readExactFromClient(WiFiClient &client, uint8_t *buf, size_t len, unsigned long timeoutMs) {
  size_t total = 0;
  unsigned long lastDataTime = millis();

  while (total < len) {
    int avail = client.available();
    if (avail <= 0) {
      if (!client.connected()) {
        break;
      }
      if (millis() - lastDataTime >= timeoutMs) {
        Serial.println(F("Timeout reached while reading request body"));
        break;
      }
      delay(1);
      continue;
    }

    size_t toRead = len - total;
    if ((size_t)avail < toRead) {
      toRead = (size_t)avail;
    }
    int n = client.read(buf + total, toRead);
    if (n <= 0) {
      break;
    }
    total += (size_t)n;
    lastDataTime = millis();
  }

  return total;
}

void saveFile(const Request &request, WiFiClient &client) {
  if (request.contentLength < PMX_HEADER_SIZE || request.contentLength > PMX_MAX_FILE_SIZE) {
    sendError(400, client);
    return;
  }

  uint8_t hdr[PMX_HEADER_SIZE];
  if (readExactFromClient(client, hdr, PMX_HEADER_SIZE, READ_TIMEOUT_MS) != PMX_HEADER_SIZE) {
    sendError(400, client);
    return;
  }

  uint16_t id = 0;
  uint16_t timing = 0;
  uint8_t frameAmount = 0;
  if (!parsePmxHeader(hdr, request.contentLength, id, timing, frameAmount) || timing < 10) {
    sendError(400, client);
    return;
  }

  String path = String("/gallery/");
  path.concat(id);

  bool wasActive = (current_animation.file && current_animation.id == id);
  if (wasActive) {
    resetCurrentAnimation();
  }

  SD.remove(path.c_str());
  File dataFile = SD.open(path.c_str(), FILE_WRITE);
  if (!dataFile) {
    if (wasActive) {
      gallery.rewindDirectory();
      File fallback = openNextGalleryFile();
      if (fallback) {
        loadAnimation(fallback);
      } else {
        FastLED.clear();
        FastLED.show();
      }
    }
    sendError(500, client);
    return;
  }

  bool readOk = true;
  bool writeOk = (dataFile.write(hdr, PMX_HEADER_SIZE) == PMX_HEADER_SIZE);

  size_t remaining = request.contentLength - PMX_HEADER_SIZE;
  uint8_t buf[512];
  while (remaining > 0 && writeOk) {
    size_t chunk = (remaining > sizeof(buf)) ? sizeof(buf) : remaining;
    size_t got = readExactFromClient(client, buf, chunk, READ_TIMEOUT_MS);
    if (got != chunk) {
      readOk = false;
      break;
    }
    if (dataFile.write(buf, got) != got) {
      writeOk = false;
      break;
    }
    remaining -= got;
  }

  dataFile.close();

  if (!readOk || !writeOk) {
    SD.remove(path.c_str());
    if (wasActive) {
      gallery.rewindDirectory();
      File fallback = openNextGalleryFile();
      if (fallback) {
        loadAnimation(fallback);
      } else {
        FastLED.clear();
        FastLED.show();
      }
    }
    sendError(!readOk ? 400 : 500, client);
    return;
  }

  if (wasActive || !current_animation.file) {
    File updated = SD.open(path.c_str());
    if (updated) {
      loadAnimation(updated);
    }
  }

  printHeader(client, 200, F("OK"), "", 0, "no-store");
}

bool parsePositiveId(const String &raw, int &outId) {
  if (raw.length() == 0) {
    return false;
  }
  for (unsigned int i = 0; i < raw.length(); i++) {
    char c = raw.charAt(i);
    if (c < '0' || c > '9') {
      return false;
    }
  }
  int val = raw.toInt();
  if (val <= 0) {
    return false;
  }
  outId = val;
  return true;
}

void lsGallery(const Request &request, WiFiClient &client) {
  File dir = SD.open(F("/gallery"));
  if (!dir) {
    sendError(500, client);
    return;
  }

  String json = "{\"files\":[";
  bool first = true;

  while (true) {
    File entry = dir.openNextFile();
    if (!entry) {
      break;
    }
    const char *name = entry.name();
    if (!entry.isDirectory() && name != nullptr) {
      String nameStr(name);
      int parsedId = 0;
      if (parsePositiveId(nameStr, parsedId)) {
        if (!first) {
          json += ',';
        }
        json += '"';
        json += nameStr;
        json += '"';
        first = false;
      }
    }
    entry.close();
  }
  dir.close();

  json += "]}";
  printHeader(client, 200, F("OK"), F("application/json"), (long)json.length(), "no-store");
  client.print(json);
}

void deleteFile(const String &idStr, WiFiClient &client) {
  int id = 0;
  if (!parsePositiveId(idStr, id)) {
    sendError(400, client);
    return;
  }

  String path = String("/gallery/");
  path.concat(id);

  if (!SD.exists(path.c_str())) {
    sendError(404, client);
    return;
  }

  bool wasActive = (current_animation.file && current_animation.id == id);
  if (wasActive) {
    resetCurrentAnimation();
  }

  if (!SD.remove(path.c_str())) {
    sendError(500, client);
    return;
  }

  if (wasActive) {
    gallery.rewindDirectory();
    File nextFile = openNextGalleryFile();
    if (nextFile) {
      loadAnimation(nextFile);
    } else {
      FastLED.clear();
      FastLED.show();
    }
  }

  printHeader(client, 200, F("OK"), "", 0, "no-store");
}

void serveFile(const Request &request, WiFiClient &client) {
  if (request.path.length() == 0 || !request.path.startsWith("/") ||
      request.path.indexOf("..") != -1 || request.path.indexOf('\\') != -1) {
    sendError(400, client);
    return;
  }

  String filePath = request.path;
  File dataFile = SD.open(filePath.c_str());
  if (dataFile && dataFile.isDirectory()) {
    filePath += filePath.endsWith("/") ? "index.htm" : "/index.htm";
    dataFile.close();
    dataFile = SD.open(filePath.c_str());
  }

  if (!dataFile) {
    sendError(404, client);
    return;
  }

  String dataType = "text/plain";
  bool isStaticAsset = false;
  if (filePath.startsWith("/gallery/")) {
    dataType = "application/octet-stream";
  } else if (filePath.endsWith(".htm") || filePath.endsWith(".html")) {
    dataType = "text/html";
  } else if (filePath.endsWith(".css")) {
    dataType = "text/css";
    isStaticAsset = true;
  } else if (filePath.endsWith(".js") || filePath.endsWith(".mjs")) {
    dataType = "application/javascript";
    isStaticAsset = true;
  } else if (filePath.endsWith(".png")) {
    dataType = "image/png";
    isStaticAsset = true;
  } else if (filePath.endsWith(".gif")) {
    dataType = "image/gif";
    isStaticAsset = true;
  } else if (filePath.endsWith(".jpg")) {
    dataType = "image/jpeg";
    isStaticAsset = true;
  }

  if (request.query.indexOf("download") >= 0) {
    dataType = "application/octet-stream";
  }

  const char *cacheControl = "no-cache";
  if (filePath.startsWith("/gallery/")) {
    cacheControl = "no-store";
  } else if (isStaticAsset) {
    cacheControl = "public, max-age=3600";
  }

  printHeader(client, 200, F("OK"), dataType, (long)dataFile.size(), cacheControl);

  uint8_t buf[512];
  while (dataFile.available() && client.connected()) {
    int bytesRead = dataFile.read(buf, sizeof(buf));
    if (bytesRead <= 0) {
      break;
    }
    client.write(buf, (size_t)bytesRead);
  }

  dataFile.close();
}

void handleRequest(const Request &request, WiFiClient &client) {
  if (request.method == "OPTIONS") {
    printHeader(client, 204, F("No Content"), "", 0, nullptr);
    return;
  }

  if (request.path.length() == 0) {
    sendError(400, client);
    return;
  }

  if (request.path == "/save") {
    saveFile(request, client);
    return;
  } else if (request.path == "/list") {
    lsGallery(request, client);
    return;
  } else if (request.path.startsWith("/delete/")) {
    deleteFile(request.path.substring(8), client);
    return;
  } else if (request.method == "DELETE" && request.path.startsWith("/gallery/")) {
    deleteFile(request.path.substring(9), client);
    return;
  }

  serveFile(request, client);
}

Request parseRequest(WiFiClient &client) {
  Request request;
  request.contentLength = 0;

  String req = client.readStringUntil('\r');
  client.readStringUntil('\n');

  // Parse Method and Path
  int addr_start = req.indexOf(' ');
  int addr_end = req.indexOf(' ', addr_start + 1);
  if (addr_start == -1 || addr_end == -1) {
    return request;
  }

  request.method = req.substring(0, addr_start);
  String url = req.substring(addr_start + 1, addr_end);
  String query = "";
  int hasQuery = url.indexOf('?');

  if (hasQuery != -1) {
    query = url.substring(hasQuery + 1);
    url = url.substring(0, hasQuery);
  }

  int raw_length = get_content_length(client);
  request.contentLength = (raw_length > 0) ? (size_t)raw_length : 0;
  request.path = url;
  request.query = query;

  Serial.print(F("Request "));
  Serial.print(request.method);
  Serial.print(' ');
  Serial.print(request.path);
  Serial.print(F(" Content-Length="));
  Serial.println(request.contentLength);

  return request;
}

int get_content_length(WiFiClient &client) {
  int content_length = 0;
  while (client.connected()) {
    String req = client.readStringUntil('\r');
    client.readStringUntil('\n');

    if (req == "")
      break; // no more headers

    int headerDiv = req.indexOf(':');

    if (headerDiv == -1)
      break; // no valid header

    String headerName = req.substring(0, headerDiv);
    String headerValue = req.substring(headerDiv + 1);

    headerValue.trim();

    if (headerName.equalsIgnoreCase("Content-Length")) {
      content_length = headerValue.toInt();
    }
  }
  return content_length;
}

void printWifiStatus() {
  IPAddress ip = WiFi.localIP();
  long rssi = WiFi.RSSI();
  Serial.print(F("IP Address: "));
  Serial.println(ip);
  Serial.print(F("signal strength (RSSI):"));
  Serial.print(rssi);
  Serial.println(F(" dBm"));
  Serial.print(F("To see this page in action, open a browser to http://"));
  Serial.println(ip);
}
