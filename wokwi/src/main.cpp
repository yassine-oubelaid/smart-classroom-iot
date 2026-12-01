#include <Arduino.h>
#include "access_environment.h"
#include "lighting.h"
#include "fire_safety.h"
#include "air_quality.h"

// ============================================================
// PROGRAMME PRINCIPAL — SMART CLASSROOM (ESP32 UNIQUE)
// ============================================================
// PARTIE 01 : controle d'acces RFID et environnement (DHT22)
//             src/modules/access_environment.cpp
// PARTIE 02 : eclairage intelligent (PIR + potentiometre)
//             src/modules/lighting.cpp
// PARTIE 03 : gaz / incendie (MQ-2 + relais + boutons)
//             src/modules/fire_safety.cpp
// PARTIE 04 : qualite de l'air et ouverture de la fenetre
//             src/modules/air_quality.cpp
//
// La partie 03 demande l'ouverture de la porte a la partie 01.
// LED rouge et buzzer de la partie 03 sont independants du RFID.
// La partie 04 commande un SECOND servo reserve a la fenetre.
// Deux LCD independants : 0x27 (acces), 0x26 (CO2), bus I2C commun.
// ============================================================

void setup() {
  Serial.begin(115200);
  accessEnvironmentSetup();
  lightingSetup();
  fireSafetySetup();
  airQualitySetup();
}

void loop() {
  // Priorite au module de securite pour ouvrir le seul servo.
  fireSafetyLoop();
  airQualityLoop();
  lightingLoop();
  accessEnvironmentLoop();
}
