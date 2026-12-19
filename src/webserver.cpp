#include "webserver.h"
#include "config.h"
#include "display.h"
#include "pmx.h"
#include <SD.h>
#include <WiFiClient.h>
#include <WiFiNINA.h>
#include <WiFiServer.h>

struct Request {
  String method;
  String path;
  String query;
  size_t contentLength;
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

static void printHeader(WiFiClient &client, int code, const __FlashStringHelper *status, const String &type, long contentLength, const char *cacheControl) {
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

  SD.remove(path.c_str());
  File dataFile = SD.open(path.c_str(), FILE_WRITE);
  if (!dataFile) {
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
    SD.remove(path.c_str());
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

static void deleteFile(const String &idStr, WiFiClient &client) {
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

  bool wasActive = displayHasActiveAnimation() && displayActiveId() == (uint16_t)id;
  if (wasActive) {
    displayReleaseActive();
  }

  if (!SD.remove(path.c_str())) {
    sendError(500, client);
    return;
  }

  if (wasActive) {
    displayRecoverAfterRemoval();
  }

  printHeader(client, 200, F("OK"), "", 0, "no-store");
}

static void serveFile(const Request &request, WiFiClient &client) {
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
  } else if (request.path.startsWith("/delete/")) {
    deleteFile(request.path.substring(8), client);
    return;
  } else if (request.method == "DELETE" && request.path.startsWith("/gallery/")) {
    deleteFile(request.path.substring(9), client);
    return;
  }

  serveFile(request, client);
}

static int getContentLength(WiFiClient &client) {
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
    }
  }
  return contentLength;
}

static Request parseRequest(WiFiClient &client) {
  Request request;
  request.contentLength = 0;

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

  int rawLength = getContentLength(client);
  request.contentLength = (rawLength > 0) ? (size_t)rawLength : 0;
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
