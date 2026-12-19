#include <SPI.h>
#include <SdFat.h>
#include <FastLED.h>
#include <WiFiNINA.h>
#include "secrets.h"
#include "src/config.h"
#include "src/display.h"
#include "src/storage.h"
#include "src/webserver.h"

volatile bool buttonPressed = false;
unsigned long lastDebounceTime = 0;
unsigned long lastWifiCheck = 0;
bool wifiConnected = true;

char ssid[] = SSID;
char pass[] = PASSWORD;
int status = WL_IDLE_STATUS;

void buttonToggled() {
  buttonPressed = true;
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

void checkWifiConnection() {
  unsigned long now = millis();
  if (now - lastWifiCheck < WIFI_RECONNECT_INTERVAL_MS) {
    return;
  }
  lastWifiCheck = now;

  if (WiFi.status() != WL_CONNECTED) {
    if (wifiConnected) {
      Serial.println(F("WiFi connection lost, attempting reconnect..."));
      wifiConnected = false;
    }
    WiFi.begin(ssid, pass);
  } else if (!wifiConnected) {
    Serial.println(F("WiFi reconnected!"));
    wifiConnected = true;
    webserverInit();
    printWifiStatus();
  }
}

void setup() {
  delay(500);  // power-up safety delay
  Serial.begin(115200);

  #ifdef DEBUG_SERIAL
  while (!Serial);  // Wait for serial port to connect
  #endif

  displayInit();

  for (uint8_t s = 0; s < 4; s++) {
    displayShowWifiConnecting(s);
    delay(250);
  }

  pinMode(BUTTON_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BUTTON_PIN), buttonToggled, FALLING);

  if (WiFi.status() == WL_NO_MODULE) {
    Serial.println(F("Communication with WiFi module failed!"));
    displayShowWifiError();
    while (true)
      ;
  }

  String fv = WiFi.firmwareVersion();
  if (fv < WIFI_FIRMWARE_LATEST_VERSION) {
    Serial.println(F("Please upgrade the firmware"));
  }

  uint8_t wifiStep = 0;
  while (status != WL_CONNECTED) {
    Serial.print(F("Attempting to connect to Network named: "));
    Serial.println(ssid);

    displayShowWifiConnecting(wifiStep++);
    status = WiFi.begin(ssid, pass);

    unsigned long waitStart = millis();
    while (status != WL_CONNECTED && millis() - waitStart < 10000) {
      delay(300);
      status = WiFi.status();
      if (status == WL_CONNECTED) {
        break;
      }
      displayShowWifiConnecting(wifiStep++);
    }
  }

  displayShowWifiConnected();
  wifiConnected = true;
  lastWifiCheck = millis();
  webserverInit();
  printWifiStatus();
  delay(600);

  Serial.println(F("Initializing SD card..."));

  if (!storageInit()) {
    Serial.println(F("SD init failed!"));
    displayShowError();
    while (true)
      ;
  }
  Serial.println(F("SD card initialized."));

  if (!displayInitGallery()) {
    displayShowError();
    while (true)
      ;
  }
}

void loop() {
  if (buttonPressed) {
    buttonPressed = false;
    unsigned long now = millis();
    if (now - lastDebounceTime >= DEBOUNCE_MS) {
      lastDebounceTime = now;
      displayNextAnimation();
    }
  }

  displayUpdate();
  checkWifiConnection();

  if (wifiConnected) {
    webserverHandleClient();
  }
}
