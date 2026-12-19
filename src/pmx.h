#pragma once

#include "config.h"

struct PmxHeader {
  uint16_t id;
  uint16_t timing;
  uint8_t frameAmount;
};

uint16_t readU16LE(const uint8_t *buf);
bool parsePmxHeader(const uint8_t *hdr, size_t totalSize, PmxHeader &out);
bool parsePositiveId(const String &raw, int &outId);
bool parseByteValue(const String &raw, uint8_t &outVal);
