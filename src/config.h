#pragma once

#include <Arduino.h>

constexpr uint8_t DATA_PIN = 6;    // Digital Pin 6
constexpr uint8_t BUTTON_PIN = 2;  // Digital Pin 2
constexpr uint8_t SD_CS_PIN = 4;   // Digital Pin 4

constexpr uint16_t NUM_LEDS = 256;
constexpr uint8_t BRIGHTNESS = 255;
#define MATRIX_LED_TYPE WS2815
#define MATRIX_COLOR_ORDER GRB
constexpr uint8_t COLS = 16;
constexpr uint8_t ROWS = NUM_LEDS / COLS;

constexpr size_t PMX_HEADER_SIZE = 48;
constexpr size_t PMX_FRAME_BYTES = NUM_LEDS * 3;
constexpr size_t PMX_MAX_FILE_SIZE = PMX_HEADER_SIZE + 255UL * PMX_FRAME_BYTES;

extern const uint8_t PMX_MAGIC[4];

constexpr unsigned long DEBOUNCE_MS = 250;
constexpr unsigned long READ_TIMEOUT_MS = 5000;
constexpr unsigned long WIFI_RECONNECT_INTERVAL_MS = 15000;
constexpr int MAX_GALLERY_SCAN_ENTRIES = 128;

constexpr const char *AWTRIX_KEY_PATH = "/awtrix.key";
constexpr size_t AWTRIX_KEY_MAX_LEN = 256;
