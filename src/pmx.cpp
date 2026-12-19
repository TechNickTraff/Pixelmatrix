#include "pmx.h"
#include <string.h>

const uint8_t PMX_MAGIC[4] = {'P', 'M', 'X', '1'};

uint16_t readU16LE(const uint8_t *buf) {
  return (uint16_t)buf[0] | ((uint16_t)buf[1] << 8);
}

bool parsePmxHeader(const uint8_t *hdr, size_t totalSize, PmxHeader &out) {
  if (memcmp(hdr, PMX_MAGIC, 4) != 0) {
    return false;
  }

  uint16_t id = readU16LE(hdr + 4);
  uint16_t timing = readU16LE(hdr + 6);
  uint8_t frameAmount = hdr[8];
  uint8_t cols = hdr[9];
  uint8_t rows = hdr[10];

  if (id == 0 || frameAmount == 0 || cols != COLS || rows != ROWS) {
    return false;
  }

  size_t expectedSize = (size_t)PMX_HEADER_SIZE + (size_t)frameAmount * (size_t)PMX_FRAME_BYTES;
  if (totalSize != expectedSize) {
    return false;
  }

  out.id = id;
  out.timing = timing;
  out.frameAmount = frameAmount;
  return true;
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

bool parseByteValue(const String &raw, uint8_t &outVal) {
  if (raw.length() == 0) {
    return false;
  }
  for (unsigned int i = 0; i < raw.length(); i++) {
    char c = raw.charAt(i);
    if (c < '0' || c > '9') {
      return false;
    }
  }
  long val = raw.toInt();
  if (val < 0 || val > 255) {
    return false;
  }
  outVal = (uint8_t)val;
  return true;
}
