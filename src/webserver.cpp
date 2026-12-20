#include "webserver.h"
#include "config.h"
#include "display.h"
#include "pmx.h"
#include "storage.h"
#include <WiFiClient.h>
#include <WiFiNINA.h>
#include <WiFiServer.h>

struct Request {
  String method;
  String path;
  String query;
  size_t contentLength;
  bool acceptsGzip;
};

static WiFiServer server(80);

static const __FlashStringHelper *httpStatusText(int code) {
  switch (code) {
    case 400: return F("Bad Request");
    case 404: return F("Not Found");
    case 500: return F("Internal Server Error");
    default: return F("Error");
  }
}

static void printHeader(WiFiClient &client, int code, const __FlashStringHelper *status, const String &type, long contentLength, const char *cacheControl, const char *contentEncoding = nullptr) {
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
  if (contentEncoding != nullptr) {
    client.print(F("Content-Encoding: "));
    client.println(contentEncoding);
    client.println(F("Vary: Accept-Encoding"));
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

static void sendError(int errorCode, WiFiClient &client) {
  printHeader(client, errorCode, httpStatusText(errorCode), "", 0, nullptr);
}

static size_t readExactFromClient(WiFiClient &client, uint8_t *buf, size_t len, unsigned long timeoutMs) {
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

static void saveFile(const Request &request, WiFiClient &client) {
  if (request.contentLength < PMX_HEADER_SIZE || request.contentLength > PMX_MAX_FILE_SIZE) {
    sendError(400, client);
    return;
  }

  uint8_t hdr[PMX_HEADER_SIZE];
  if (readExactFromClient(client, hdr, PMX_HEADER_SIZE, READ_TIMEOUT_MS) != PMX_HEADER_SIZE) {
    sendError(400, client);
    return;
  }

  PmxHeader meta;
  if (!parsePmxHeader(hdr, request.contentLength, meta) || meta.timing < 10) {
    sendError(400, client);
    return;
  }

  String path = String("/gallery/");
  path.concat(meta.id);

  bool wasActive = displayHasActiveAnimation() && displayActiveId() == meta.id;
  if (wasActive) {
    displayReleaseActive();
  }

  sd.remove(path.c_str());
  FsFile dataFile;
  if (!dataFile.open(path.c_str(), O_WRONLY | O_CREAT | O_TRUNC)) {
    if (wasActive) {
      displayRecoverAfterRemoval();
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
    sd.remove(path.c_str());
    if (wasActive) {
      displayRecoverAfterRemoval();
    }
    sendError(!readOk ? 400 : 500, client);
    return;
  }

  if (wasActive || !displayHasActiveAnimation()) {
    displayLoadById(meta.id);
  }

  printHeader(client, 200, F("OK"), "", 0, "no-store");
}

static void lsGallery(WiFiClient &client) {
  FsFile dir;
  if (!dir.open("/gallery", O_RDONLY) || !dir.isDir()) {
    dir.close();
    sendError(500, client);
    return;
  }

  String json = "{\"files\":[";
  bool first = true;
  uint8_t seenIds[32] = {0};

  FsFile entry;
  for (int scanned = 0; scanned < MAX_GALLERY_SCAN_ENTRIES && entry.openNext(&dir, O_RDONLY); scanned++) {
    char name[64];
    name[0] = '\0';
    entry.getName(name, sizeof(name));
    if (!entry.isDir() && !entry.isHidden() && name[0] != '\0') {
      String nameStr(name);
      int parsedId = 0;
      if (parsePositiveId(nameStr, parsedId)) {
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

static void deleteFile(const String &idStr, WiFiClient &client) {
  int id = 0;
  if (!parsePositiveId(idStr, id)) {
    sendError(400, client);
    return;
  }

  String path = String("/gallery/");
  path.concat(id);

  if (!sd.exists(path.c_str())) {
    sendError(404, client);
    return;
  }

  bool wasActive = displayHasActiveAnimation() && displayActiveId() == (uint16_t)id;
  if (wasActive) {
    displayReleaseActive();
  }

  if (!sd.remove(path.c_str())) {
    sendError(500, client);
    return;
  }

  if (wasActive) {
    displayRecoverAfterRemoval();
  }

  printHeader(client, 200, F("OK"), "", 0, "no-store");
}

static void sendStatus(WiFiClient &client) {
  String json = "{\"activeId\":";
  json += displayHasActiveAnimation() ? displayActiveId() : 0;
  json += ",\"brightness\":";
  json += displayGetBrightness();
  json += ",\"live\":";
  json += displayIsLive() ? "true" : "false";
  json += "}";
  printHeader(client, 200, F("OK"), F("application/json"), (long)json.length(), "no-store");
  client.print(json);
}

static void playAnimation(const String &idStr, WiFiClient &client) {
  int id = 0;
  if (!parsePositiveId(idStr, id)) {
    sendError(400, client);
    return;
  }

  String path = String("/gallery/");
  path.concat(id);

  if (!sd.exists(path.c_str())) {
    sendError(404, client);
    return;
  }

  if (!displayLoadById((uint16_t)id)) {
    sendError(500, client);
    return;
  }

  sendStatus(client);
}

static void appendJsonEscaped(String &out, const String &value) {
  for (size_t i = 0; i < value.length(); i++) {
    char c = value.charAt(i);
    if (c == '"' || c == '\\') {
      out += '\\';
      out += c;
    } else if ((uint8_t)c >= 0x20) {
      out += c;
    }
  }
}

static bool readAwtrixKey(String &outKey) {
  outKey = "";
  if (!sd.exists(AWTRIX_KEY_PATH)) {
    return true;
  }
  FsFile file;
  if (!file.open(AWTRIX_KEY_PATH, O_RDONLY)) {
    return false;
  }
  char buf[AWTRIX_KEY_MAX_LEN + 1];
  int n = file.read(buf, AWTRIX_KEY_MAX_LEN);
  file.close();
  if (n < 0) {
    return false;
  }
  buf[n] = '\0';
  outKey = String(buf);
  outKey.trim();
  return true;
}

static void sendAwtrixKeyResponse(WiFiClient &client, const String &key) {
  String json = "{\"key\":\"";
  appendJsonEscaped(json, key);
  json += "\"}";
  printHeader(client, 200, F("OK"), F("application/json"), (long)json.length(), "no-store");
  client.print(json);
}

static void handleAwtrixKey(const Request &request, WiFiClient &client) {
  if (request.method == "GET") {
    String key;
    if (!readAwtrixKey(key)) {
      sendError(500, client);
      return;
    }
    sendAwtrixKeyResponse(client, key);
    return;
  }

  if (request.method == "DELETE") {
    if (sd.exists(AWTRIX_KEY_PATH)) {
      sd.remove(AWTRIX_KEY_PATH);
    }
    sendAwtrixKeyResponse(client, "");
    return;
  }

  if (request.method == "POST") {
    if (request.contentLength > AWTRIX_KEY_MAX_LEN) {
      sendError(400, client);
      return;
    }
    char buf[AWTRIX_KEY_MAX_LEN + 1];
    if (request.contentLength > 0) {
      if (readExactFromClient(client, (uint8_t *)buf, request.contentLength, READ_TIMEOUT_MS) != request.contentLength) {
        sendError(400, client);
        return;
      }
    }
    buf[request.contentLength] = '\0';
    String key(buf);
    key.trim();

    for (size_t i = 0; i < key.length(); i++) {
      uint8_t c = (uint8_t)key.charAt(i);
      if (c < 0x21 || c > 0x7e) {
        sendError(400, client);
        return;
      }
    }

    if (key.length() == 0) {
      if (sd.exists(AWTRIX_KEY_PATH)) {
        sd.remove(AWTRIX_KEY_PATH);
      }
      sendAwtrixKeyResponse(client, "");
      return;
    }

    FsFile file;
    if (!file.open(AWTRIX_KEY_PATH, O_WRONLY | O_CREAT | O_TRUNC)) {
      sendError(500, client);
      return;
    }
    size_t expected = key.length();
    size_t written = file.write((const uint8_t *)key.c_str(), expected);
    file.close();
    if (written != expected) {
      sd.remove(AWTRIX_KEY_PATH);
      sendError(500, client);
      return;
    }

    sendAwtrixKeyResponse(client, key);
    return;
  }

  sendError(400, client);
}

static bool parseUnsignedLong(const String &str, unsigned long &outValue) {
  if (str.length() == 0) {
    return false;
  }
  unsigned long acc = 0;
  for (size_t i = 0; i < str.length(); i++) {
    char c = str.charAt(i);
    if (c < '0' || c > '9') {
      return false;
    }
    unsigned long digit = (unsigned long)(c - '0');
    if (acc > (0xFFFFFFFFUL - digit) / 10UL) {
      return false;
    }
    acc = acc * 10UL + digit;
  }
  outValue = acc;
  return true;
}

static bool extractQueryParam(const String &query, const String &key, String &outValue);

static void handleLiveFrame(const Request &request, WiFiClient &client) {
  if (request.method != "POST" || request.contentLength != PMX_FRAME_BYTES) {
    sendError(400, client);
    return;
  }

  unsigned long ttlSeconds = 0;
  String ttlStr;
  if (extractQueryParam(request.query, "ttl", ttlStr)) {
    if (!parseUnsignedLong(ttlStr, ttlSeconds) || ttlSeconds > 86400UL) {
      sendError(400, client);
      return;
    }
  }

  uint8_t frameBuf[PMX_FRAME_BYTES];
  if (readExactFromClient(client, frameBuf, PMX_FRAME_BYTES, READ_TIMEOUT_MS) != PMX_FRAME_BYTES) {
    sendError(400, client);
    return;
  }

  displayShowLiveFrame(frameBuf, ttlSeconds);
  sendStatus(client);
}

static void setBrightness(const String &valStr, WiFiClient &client) {
  uint8_t value = 0;
  if (!parseByteValue(valStr, value)) {
    sendError(400, client);
    return;
  }

  displaySetBrightness(value);
  sendStatus(client);
}

static bool extractQueryParam(const String &query, const String &key, String &outValue) {
  int start = 0;
  while (start < (int)query.length()) {
    int amp = query.indexOf('&', start);
    if (amp == -1) {
      amp = query.length();
    }
    int eq = query.indexOf('=', start);
    if (eq != -1 && eq < amp) {
      if (query.substring(start, eq) == key) {
        outValue = query.substring(eq + 1, amp);
        return true;
      }
    }
    start = amp + 1;
  }
  return false;
}

static void serveFile(const Request &request, WiFiClient &client) {
  if (request.path.length() == 0 || !request.path.startsWith("/") ||
      request.path.indexOf("..") != -1 || request.path.indexOf('\\') != -1) {
    sendError(400, client);
    return;
  }

  String filePath = request.path;
  if (filePath.equalsIgnoreCase(AWTRIX_KEY_PATH)) {
    sendError(404, client);
    return;
  }
  FsFile dataFile;
  if (!dataFile.open(filePath.c_str(), O_RDONLY)) {
    sendError(404, client);
    return;
  }
  if (dataFile.isDir()) {
    filePath += filePath.endsWith("/") ? "index.htm" : "/index.htm";
    dataFile.close();
    if (!dataFile.open(filePath.c_str(), O_RDONLY)) {
      sendError(404, client);
      return;
    }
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
  bool isGallery = filePath.startsWith("/gallery/");
  if (isGallery) {
    cacheControl = "no-store";
  } else if (isStaticAsset) {
    cacheControl = "public, max-age=86400";
  }

  size_t bytesToSend = (size_t)dataFile.fileSize();
  const char *contentEncoding = nullptr;

  if (isGallery && request.query.indexOf("thumb=1") >= 0) {
    const size_t thumbBytes = PMX_HEADER_SIZE + PMX_FRAME_BYTES;
    if (bytesToSend > thumbBytes) {
      bytesToSend = thumbBytes;
    }
  } else if (!isGallery && request.acceptsGzip) {
    String gzPath = filePath + ".gz";
    if (sd.exists(gzPath.c_str())) {
      dataFile.close();
      if (dataFile.open(gzPath.c_str(), O_RDONLY)) {
        bytesToSend = (size_t)dataFile.fileSize();
        contentEncoding = "gzip";
      } else if (!dataFile.open(filePath.c_str(), O_RDONLY)) {
        sendError(404, client);
        return;
      }
    }
  }

  printHeader(client, 200, F("OK"), dataType, (long)bytesToSend, cacheControl, contentEncoding);

  uint8_t buf[512];
  size_t remaining = bytesToSend;
  while (remaining > 0 && client.connected()) {
    size_t chunk = (remaining > sizeof(buf)) ? sizeof(buf) : remaining;
    int bytesRead = dataFile.read(buf, chunk);
    if (bytesRead <= 0) {
      break;
    }
    client.write(buf, (size_t)bytesRead);
    remaining -= (size_t)bytesRead;
  }

  dataFile.close();
}

static void handleRequest(const Request &request, WiFiClient &client) {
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
    lsGallery(client);
    return;
  } else if (request.path == "/status") {
    sendStatus(client);
    return;
  } else if (request.path == "/live") {
    if (request.method == "DELETE") {
      displayStopLive();
      sendStatus(client);
      return;
    }
    handleLiveFrame(request, client);
    return;
  } else if (request.path == "/live/stop") {
    displayStopLive();
    sendStatus(client);
    return;
  } else if (request.path == "/config/awtrix-key") {
    handleAwtrixKey(request, client);
    return;
  } else if (request.path.startsWith("/play/")) {
    playAnimation(request.path.substring(6), client);
    return;
  } else if (request.path.startsWith("/brightness/")) {
    setBrightness(request.path.substring(12), client);
    return;
  } else if (request.path == "/brightness") {
    String valStr;
    if (!extractQueryParam(request.query, "value", valStr)) {
      sendError(400, client);
      return;
    }
    setBrightness(valStr, client);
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

static void parseRequestHeaders(WiFiClient &client, Request &request) {
  int contentLength = 0;
  while (client.connected()) {
    String req = client.readStringUntil('\r');
    client.readStringUntil('\n');

    if (req == "") {
      break;
    }

    int headerDiv = req.indexOf(':');
    if (headerDiv == -1) {
      break;
    }

    String headerName = req.substring(0, headerDiv);
    String headerValue = req.substring(headerDiv + 1);
    headerValue.trim();

    if (headerName.equalsIgnoreCase("Content-Length")) {
      contentLength = headerValue.toInt();
    } else if (headerName.equalsIgnoreCase("Accept-Encoding") &&
               headerValue.indexOf("gzip") != -1) {
      request.acceptsGzip = true;
    }
  }
  request.contentLength = (contentLength > 0) ? (size_t)contentLength : 0;
}

static Request parseRequest(WiFiClient &client) {
  Request request;
  request.contentLength = 0;
  request.acceptsGzip = false;

  String req = client.readStringUntil('\r');
  client.readStringUntil('\n');

  int addrStart = req.indexOf(' ');
  int addrEnd = req.indexOf(' ', addrStart + 1);
  if (addrStart == -1 || addrEnd == -1) {
    return request;
  }

  request.method = req.substring(0, addrStart);
  String url = req.substring(addrStart + 1, addrEnd);
  String query = "";
  int hasQuery = url.indexOf('?');

  if (hasQuery != -1) {
    query = url.substring(hasQuery + 1);
    url = url.substring(0, hasQuery);
  }

  parseRequestHeaders(client, request);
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

void webserverInit() {
  server.begin();
}

void webserverHandleClient() {
  WiFiClient client = server.available();
  if (!client) {
    return;
  }

  Serial.println(F("request detected"));
  if (client.available()) {
    Request request = parseRequest(client);
    handleRequest(request, client);
  }
  delay(1);
  client.stop();
  Serial.println(F("request closed"));
}
