#include <Arduino.h>
#include "fire_safety.h"
#include "access_environment.h"

// ============================================================
// PARTIE 03 — SECURITE GAZ / INCENDIE (MQ-2)
// Origine : projet ENNAHLI (sketch.ino fourni).
//
// Adaptations necessaires a l'ESP32 principal :
// - Le servo de la PORTE GPIO13 reste pilote par la partie 01.
// - Alarme INCENDIE dediee : buzzer GPIO12 et LED rouge
//   physiquement distincte des equipements RFID.
// - LED rouge incendie et relais partagent GPIO15 :
//   les deux s'activent ensemble sur une alerte incendie.
// - MQ-2 : GPIO36 (VP, ADC1), libre apres integration.
// - Relais : GPIO15 (demonstration de ventilation).
// - Bouton EMERGENCY : GPIO39 (VN) avec pull-up externe 10 kOhm.
//   Cette resistance est indispensable : GPIO39 n'a pas de pull-up interne.
// - Bouton RESET : GPIO0, entree avec pull-up interne.
// - Filtrage, seuils et temporisations d'origine conserves.
//
// IMPORTANT : le MQ-2 simule n'est pas un detecteur incendie
// certifie. La tension analogique reelle doit etre adaptee
// aux entrees 3,3 V de l'ESP32. GPIO0 et GPIO15 sont des
// broches de configuration au demarrage : verifier le boot
// lors d'une realisation materielle.
// ============================================================

namespace {
constexpr uint8_t GAS_PIN = 36;
constexpr uint8_t RELAY_PIN = 15;
constexpr uint8_t FIRE_BUZZER_PIN = 12;
constexpr uint8_t EMERGENCY_PIN = 39;
constexpr uint8_t RESET_PIN = 0;

constexpr int FIRE_ON_DELTA = 170;
constexpr int FIRE_OFF_DELTA = 80;
constexpr uint32_t FIRE_CONFIRM_MS = 800UL;
constexpr uint32_t SAFE_CONFIRM_MS = 1000UL;
constexpr uint32_t STATUS_INTERVAL_MS = 1000UL;

bool gasAlert = false;
bool manualEmergency = false;
bool previousEmergencyButton = false;
bool previousResetButton = false;
bool lastAlarm = false;
int cleanGas = 0;
float smoothGas = 0.0f;
uint32_t fireTimer = 0;
uint32_t safeTimer = 0;
uint32_t lastPrint = 0;
uint32_t lastBeep = 0;

void updateGas(uint32_t now, int gas) {
  smoothGas = 0.85f * smoothGas + 0.15f * gas;
  const int delta = static_cast<int>(smoothGas) - cleanGas;

  if (!gasAlert) {
    safeTimer = 0;
    if (delta >= FIRE_ON_DELTA) {
      if (fireTimer == 0) fireTimer = now;
      if (now - fireTimer >= FIRE_CONFIRM_MS) {
        gasAlert = true;
        fireTimer = 0;
        Serial.println(F("[INCENDIE] GAZ DETECTE"));
      }
    } else {
      fireTimer = 0;
    }
  } else {
    fireTimer = 0;
    if (delta <= FIRE_OFF_DELTA) {
      if (safeTimer == 0) safeTimer = now;
      if (now - safeTimer >= SAFE_CONFIRM_MS) {
        gasAlert = false;
        safeTimer = 0;
        Serial.println(F("[INCENDIE] GAZ RETOUR A LA NORMALE"));
      }
    } else {
      safeTimer = 0;
    }
  }
}

void updateButtons() {
  // GPIO39 ne possede pas de resistance de rappel interne ;
  // une resistance de 10 kOhm vers 3V3 figure dans diagram.json.
  const bool pressedEmergency = digitalRead(EMERGENCY_PIN) == LOW;
  const bool pressedReset = digitalRead(RESET_PIN) == LOW;

  if (pressedEmergency && !previousEmergencyButton) {
    manualEmergency = true;
    Serial.println(F("[INCENDIE] URGENCE MANUELLE ACTIVE"));
  }
  if (pressedReset && !previousResetButton && !pressedEmergency) {
    manualEmergency = false;
    Serial.println(F("[INCENDIE] REINITIALISATION MANUELLE"));
  }
  previousEmergencyButton = pressedEmergency;
  previousResetButton = pressedReset;
}
} // namespace

void fireSafetySetup() {
  pinMode(GAS_PIN, INPUT);
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(FIRE_BUZZER_PIN, OUTPUT);
  noTone(FIRE_BUZZER_PIN);
  digitalWrite(RELAY_PIN, LOW);
  pinMode(EMERGENCY_PIN, INPUT);  // Pull-up externe obligatoire
  pinMode(RESET_PIN, INPUT_PULLUP);

  // Calibration de reference de l'air propre, identique au
  // principe du projet d'origine (30 mesures).
  long total = 0;
  for (int i = 0; i < 30; ++i) {
    total += analogRead(GAS_PIN);
    delay(20);
  }
  cleanGas = static_cast<int>(total / 30);
  smoothGas = cleanGas;
  Serial.print(F("[INCENDIE] Reference gaz : "));
  Serial.println(cleanGas);
}

void fireSafetyLoop() {
  const uint32_t now = millis();
  const int gas = analogRead(GAS_PIN);
  updateGas(now, gas);
  updateButtons();

  const bool alarm = gasAlert || manualEmergency;
  if (alarm != lastAlarm) {
    // La partie 01 est l'unique proprietaire du servo.
    accessEnvironmentSetSafetyAlarm(alarm);
    if (!alarm) noTone(FIRE_BUZZER_PIN);
    lastAlarm = alarm;
  }

  // LED d'incendie dediee et relais sur la meme ligne GPIO15.
  // Cette liaison reagit aussi au bouton EMERGENCY.
  digitalWrite(RELAY_PIN, alarm ? HIGH : LOW);

  // Sirene INCENDIE autonome : aucun usage du buzzer RFID GPIO27.
  if (alarm && now - lastBeep >= 800UL) {
    lastBeep = now;
    tone(FIRE_BUZZER_PIN, 1250, 550);
  }

  if (now - lastPrint >= STATUS_INTERVAL_MS) {
    lastPrint = now;
    Serial.print(F("[INCENDIE] gaz=")); Serial.print(gas);
    Serial.print(F(" delta=")); Serial.print(static_cast<int>(smoothGas) - cleanGas);
    Serial.print(F(" gaz_alerte=")); Serial.print(gasAlert ? F("OUI") : F("NON"));
    Serial.print(F(" urgence=")); Serial.print(manualEmergency ? F("OUI") : F("NON"));
    Serial.print(F(" porte_ouverte=")); Serial.println(alarm ? F("OUI") : F("NON"));
  }
}
