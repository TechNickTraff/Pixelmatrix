#include <SD.h>
#include <FastLED.h>
#include <SPI.h>
#include <WiFiNINA.h>
#include <WiFiClient.h>
#include <WiFiServer.h>
#include <ArduinoJson.h>
#include "secrets.h"

#define DATA_PIN 6    // Digital Pin 6
#define BUTTON_PIN 2  // Digital Pin 2
#define SD_CS_PIN 4   // Digital Pin 4
#define NUM_LEDS 256
#define BRIGHTNESS 255
#define LED_TYPE WS2815
#define COLOR_ORDER GRB
#define COLS 16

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
  String path;
  String query;
  String body;
};

struct Animation {
  int id;
  int timing;
  int frame_amount;
  File file;  // Keep reference to the open file
  int currentFrameIndex;
  CRGB frameBuffer[NUM_LEDS];  // Store only one frame at a time
};

Animation current_animation;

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

void drawBitmap(const CRGB *bitmap) {
  for (int row = 0; row < NUM_LEDS / COLS; row++) {
    int rowOffset = row * COLS;
    for (int col = 0; col < COLS; col++) {
      int ledCol = (row % 2 == 0) ? col : (COLS - col - 1);
      leds[rowOffset + ledCol] = bitmap[rowOffset + col];
    }
  }
  FastLED.show();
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
    if (loadFrame(frameIndex)) {
      drawBitmap(animation.frameBuffer);
    }
  }
}

bool loadFrame(int frameIndex) {
  if (!current_animation.file) {
    Serial.println(F("No file to load frame from!"));
    return false;
  }

  Serial.print(F("Loading frame at index "));
  Serial.println(frameIndex);

  JsonDocument filter;
  filter["data"] = true;

  current_animation.file.seek(0);

  JsonDocument frameDoc;
  DeserializationError error = deserializeJson(frameDoc, current_animation.file, DeserializationOption::Filter(filter));

  if (error) {
    Serial.print(F("deserializeJson() failed: "));
    Serial.println(error.c_str());
    return false;
  }

  JsonArray frames = frameDoc["data"].as<JsonArray>();
  if (frames.isNull()) {
    Serial.println(F("Frame data is null!"));
    return false;
  }

  if (frameIndex < 0 || (size_t)frameIndex >= frames.size()) {
    Serial.println(F("Requested frame index is out of range!"));
    return false;
  }

  JsonArray frame = frames[frameIndex].as<JsonArray>();
  if (frame.isNull()) {
    Serial.println(F("Frame is null!"));
    return false;
  }

  if (frame.size() != NUM_LEDS) {
    Serial.print(F("Frame has wrong dimensions: "));
    Serial.println(frame.size());
    return false;
  }

  for (size_t i = 0; i < NUM_LEDS; i++) {
    const char *color = frame[i].as<const char*>();
    if (color != nullptr && color[0] == '#') {
      current_animation.frameBuffer[i] = CRGB((uint32_t)strtol(color + 1, NULL, 16));
    } else {
      current_animation.frameBuffer[i] = CRGB::Black;
    }
  }

  Serial.print(F("Successfully loaded frame "));
  Serial.println(frameIndex);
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
  if (current_animation.file) {
    current_animation.file.close();
  }
  current_animation.id = 0;
  current_animation.timing = 0;
  current_animation.frame_amount = 0;
  current_animation.currentFrameIndex = -1;

  JsonDocument filter;
  filter["id"] = true;
  filter["timing"] = true;
  filter["frame_amount"] = true;

  JsonDocument metadata;
  Serial.println(F("Deserializing metadata"));
  file.seek(0);
  DeserializationError error = deserializeJson(metadata, file, DeserializationOption::Filter(filter));

  if (error) {
    Serial.print(F("deserializeJson() failed: "));
    Serial.println(error.c_str());
    file.close();
    return;
  }

  int frameAmount = metadata["frame_amount"] | 0;
  if (frameAmount <= 0) {
    Serial.println(F("Invalid frame_amount in animation metadata"));
    file.close();
    return;
  }

  int timing = metadata["timing"] | 100;
  if (timing <= 0) {
    timing = 100;
  }

  current_animation.id = metadata["id"] | 0;
  current_animation.timing = timing;
  current_animation.frame_amount = frameAmount;
  current_animation.file = file;  // Keep reference to the open file for dynamic frame loading

  Serial.print(F("Loaded metadata for animation with "));
  Serial.print(current_animation.frame_amount);
  Serial.println(F(" frames."));

  if (loadFrame(0)) {
    current_animation.currentFrameIndex = 0;
    drawBitmap(current_animation.frameBuffer);
  }

  Serial.println(F("Finished creating animation"));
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

void sendError(int errorCode, WiFiClient &client) {
  printHeader(client, errorCode, F("Error"), "");
}

void saveFile(Request request, WiFiClient &client) {
  JsonDocument filter;
  filter["id"] = true;
  JsonDocument doc;

  DeserializationError error = deserializeJson(doc, request.body, DeserializationOption::Filter(filter));

  if (error) {
    Serial.print(F("deserializeJson() failed: "));
    Serial.println(error.c_str());
    sendError(400, client);
    return;
  }

  int id = doc["id"] | 0;
  if (id <= 0) {
    sendError(400, client);
    return;
  }

  String path = String("/gallery/");
  path.concat(id);

  bool wasActive = (current_animation.file && current_animation.id == id);
  if (wasActive) {
    current_animation.file.close();
  }

  SD.remove(path.c_str());
  File dataFile = SD.open(path.c_str(), FILE_WRITE);
  bool saved = false;
  if (dataFile) {
    dataFile.println(request.body);
    dataFile.close();
    saved = true;
    printHeader(client, 200, F("OK"), "");
  } else {
    sendError(500, client);
  }

  if (wasActive && saved) {
    File updated = SD.open(path.c_str());
    if (updated) {
      loadAnimation(updated);
    }
  }
}

void printHeader(WiFiClient &client, int code, String status, String type) {
  client.print(F("HTTP/1.1 "));
  client.print(code);
  client.println(" " + status);
  client.println(F("Access-Control-Allow-Origin: *"));
  if (type.length() > 0) {
    client.print(F("Content-type: "));
    client.println(type);
  }
  client.println();
}

void lsGallery(Request request, WiFiClient &client) {
  File dir = SD.open(F("/gallery"));
  if (!dir) {
    sendError(500, client);
    return;
  }

  JsonDocument doc;
  JsonArray files = doc["files"].to<JsonArray>();

  while (true) {
    File entry = dir.openNextFile();
    if (!entry) {
      break;
    }
    const char *name = entry.name();
    if (!entry.isDirectory() && name != nullptr && name[0] != '.') {
      files.add(String(name));
    }
    entry.close();
  }
  dir.close();

  printHeader(client, 200, F("OK"), F("application/json"));
  doc.shrinkToFit();
  String json;
  serializeJson(doc, json);
  client.println(json);
}

void deleteFile(Request request, WiFiClient &client) {
  String path = "/gallery/";
  path.concat(request.body);
  SD.remove(path);
}

void serveFile(Request request, WiFiClient &client) {
  String dataType = "text/plain";
  if (request.path.endsWith(".htm") || request.path.endsWith(".html")) {
    dataType = "text/html";
  } else if (request.path.endsWith(".css")) {
    dataType = "text/css";
  } else if (request.path.endsWith(".js") || request.path.endsWith(".mjs")) {
    dataType = "application/javascript";
  } else if (request.path.endsWith(".png")) {
    dataType = "image/png";
  } else if (request.path.endsWith(".gif")) {
    dataType = "image/gif";
  } else if (request.path.endsWith(".jpg")) {
    dataType = "image/jpeg";
  }

  File dataFile = SD.open(request.path.c_str());
  if (dataFile && dataFile.isDirectory()) {
    request.path += "/index.htm";
    dataType = "text/html";
    dataFile.close();
    dataFile = SD.open(request.path.c_str());
  }

  if (!dataFile) {
    sendError(404, client);
    return;
  }

  if (request.query.indexOf("download") >= 0) {
    dataType = "application/octet-stream";
  }

  printHeader(client, 200, F("OK"), dataType);

  while (dataFile.available()) {
    client.write(dataFile.read());
  }

  dataFile.close();
}

void handleRequest(Request request, WiFiClient &client) {
  if (request.path == "/save") {
    saveFile(request, client);
    return;
  } else if (request.path == "/list") {
    lsGallery(request, client);
    return;
  } else if (request.path == "/delete") {
    // TODO handle delete
    return;
  }
  serveFile(request, client);
}

Request parseRequest(WiFiClient &client) {
  Request request;
  String req = client.readStringUntil('\r');
  client.readStringUntil('\n');

  // Parse Path
  int addr_start = req.indexOf(' ');
  int addr_end = req.indexOf(' ', addr_start + 1);
  if (addr_start == -1 || addr_end == -1) {
    return request;
  }

  String url = req.substring(addr_start + 1, addr_end);
  String query = "";
  int hasQuery = url.indexOf('?');

  if (hasQuery != -1) {
    query = url.substring(hasQuery + 1);
    url = url.substring(0, hasQuery);
  }

  int raw_length = get_content_length(client);
  size_t content_length = (raw_length > 0) ? (size_t)raw_length : 0;
  Serial.print(F("Detected Content-Length: "));
  Serial.println(content_length);

  String bodyBuf;
  if (content_length > 0 && content_length <= 8192) {
    bodyBuf.reserve(content_length);
  }

  const unsigned long READ_TIMEOUT_MS = 5000;
  unsigned long lastDataTime = millis();
  while (bodyBuf.length() < content_length) {
    size_t avail = client.available();
    if (!avail) {
      if (!client.connected()) {
        Serial.println(F("Client disconnected while reading body"));
        break;
      }
      if (millis() - lastDataTime >= READ_TIMEOUT_MS) {
        Serial.println(F("Timeout reached while reading body"));
        break;
      }
      delay(1);
      continue;
    }

    lastDataTime = millis();
    if (bodyBuf.length() + avail > content_length) {
      avail = content_length - bodyBuf.length();
    }

    while (avail--) {
      bodyBuf += (char)client.read();
    }
  }

  request.path = url;
  request.query = query;
  request.body = bodyBuf;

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
