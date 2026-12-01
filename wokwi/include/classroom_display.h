#pragma once
#include <Arduino.h>

// ============================================================
// GESTION DES DEUX AFFICHEURS I2C INDEPENDANTS
// Partie 01 : LCD RFID / acces (20x4, adresse 0x27).
// Partie 04 : LCD CO2 / fenetre (16x2, adresse 0x26).
// Bus partage : SDA GPIO25, SCL GPIO26. Ecrans independants.
// ============================================================
void classroomDisplaySetup();
void classroomDisplayLine(uint8_t row, const String &text);
void co2DisplayLine(uint8_t row, const String &text);
