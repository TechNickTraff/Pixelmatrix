#include <SPI.h>
#include <SD.h>
#include <FastLED.h>
#include <WiFiNINA.h>
#include "secrets.h"
#include "src/config.h"
#include "src/display.h"
#include "src/webserver.h"

volatile bool buttonPressed = false;
unsigned long lastDebounceTime = 0;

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

void setup() {
  delay(3000);  // power-up safety delay
  Serial.begin(115200);

  #ifdef DEBUG_SERIAL
  while (!Serial);  // Wait for serial port to connect
  #endif

  displayInit();

  pinMode(BUTTON_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BUTTON_PIN), buttonToggled, FALLING);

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
    delay(10000);  // Slow WiFi Module >.<
  }

  webserverInit();
  printWifiStatus();

  if (!SD.begin(SD_CS_PIN)) {
    Serial.println(F("SD init failed!"));
    while (true)
      ;
  }

  if (!displayInitGallery()) {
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
  webserverHandleClient();
}
