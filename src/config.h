#pragma once

#include <Arduino.h>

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

extern const uint8_t PMX_MAGIC[4];

const unsigned long DEBOUNCE_MS = 250;
const unsigned long READ_TIMEOUT_MS = 5000;
