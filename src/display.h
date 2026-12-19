#pragma once

#include "config.h"

void displayInit();
bool displayInitGallery();
void displayUpdate();
void displayNextAnimation();
void displayClear();
bool displayHasActiveAnimation();
uint16_t displayActiveId();
void displayReleaseActive();
bool displayLoadById(uint16_t id);
void displayRecoverAfterRemoval();
uint8_t displayGetBrightness();
void displaySetBrightness(uint8_t value);
void displayShowWifiConnecting(uint8_t step);
void displayShowWifiConnected();
void displayShowWifiError();
void displayShowError();
