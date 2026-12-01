#include <Arduino.h>
#include <ESP32Servo.h>
#include "air_quality.h"
#include "classroom_display.h"

// ============================================================
// PARTIE 04 : SURVEILLANCE CO2 ET VENTILATION DE LA SALLE
// Adaptation du projet original co2-wokwi :
// - CO2 simule par un potentiometre ADC1 (GPIO32).
// - LED bleue ventilation (GPIO14).
// - Buzzer d'alerte CO2 dedie (GPIO22).
// - Servo de FENETRE independant (GPIO33).
// - LCD 16x2 dedie : adresse I2C 0x26, lignes 1 et 2.
// - Aucun appel a Supabase ; aucun changement du site.
// ============================================================
namespace {
constexpr uint8_t CO2_PIN = 32;
constexpr uint8_t VENT_LED_PIN = 14;
constexpr uint8_t CO2_BUZZER_PIN = 22;
constexpr uint8_t WINDOW_SERVO_PIN = 33;
constexpr int CO2_MIN = 400;
constexpr int CO2_MAX = 2500;
constexpr int LIMIT_GOOD = 800;
constexpr int LIMIT_ALERT = 1200;
constexpr int HYSTERESIS = 100;
constexpr uint32_t READ_INTERVAL_MS = 1000UL;
constexpr uint32_t WINDOW_STEP_INTERVAL_MS = 15UL;
constexpr uint32_t BEEP_INTERVAL_MS = 300UL;
constexpr uint8_t WINDOW_CLOSED = 0;
constexpr uint8_t WINDOW_OPEN = 90;

Servo windowServo;
uint32_t lastRead = 0;
uint32_t lastStep = 0;
uint32_t lastBeep = 0;
uint8_t beepsRemaining = 0;
bool ventilationAlert = false;
int currentAngle = WINDOW_CLOSED;
int targetAngle = WINDOW_CLOSED;
int lastDisplayedPpm = -1;
bool lastDisplayedAlert = false;

int readCO2() {
  // Valeurs simulees uniquement, NON issues d'un capteur CO2 reel.
  long sum = 0;
  for (int i = 0; i < 8; ++i) sum += analogRead(CO2_PIN);
  const int raw = static_cast<int>(sum / 8);
  return CO2_MIN + static_cast<long>(raw) * (CO2_MAX - CO2_MIN) / 4095L;
}
const char* airQuality(int ppm) {
  if (ppm < LIMIT_GOOD) return "Bonne";
  if (ppm <= LIMIT_ALERT) return "Moyenne";
  return "Mauvaise";
}
void updateWindow(uint32_t now) {
  if (currentAngle == targetAngle || now - lastStep < WINDOW_STEP_INTERVAL_MS) return;
  lastStep = now;
  if (currentAngle < targetAngle) currentAngle = min(currentAngle + 3, targetAngle);
  else currentAngle = max(currentAngle - 3, targetAngle);
  windowServo.write(currentAngle);
}
void updateBuzzer(uint32_t now) {
  if (beepsRemaining == 0 || now - lastBeep < BEEP_INTERVAL_MS) return;
  lastBeep = now;
  tone(CO2_BUZZER_PIN, 1500, 200);
  --beepsRemaining;
}
void updateAlert(int ppm) {
  if (!ventilationAlert && ppm > LIMIT_ALERT) {
    ventilationAlert = true;
    targetAngle = WINDOW_OPEN;
    digitalWrite(VENT_LED_PIN, HIGH);
    beepsRemaining = 3;
    lastBeep = millis() - BEEP_INTERVAL_MS;
    Serial.println(F("[CO2] Alerte ventilation : ouverture fenetre"));
  } else if (ventilationAlert && ppm < LIMIT_ALERT - HYSTERESIS) {
    ventilationAlert = false;
    targetAngle = WINDOW_CLOSED;
    digitalWrite(VENT_LED_PIN, LOW);
    beepsRemaining = 0;
    noTone(CO2_BUZZER_PIN);
    Serial.println(F("[CO2] Air retabli : fermeture fenetre"));
  }
}
void showCO2(int ppm) {
  co2DisplayLine(0, "CO2: " + String(ppm) + " ppm");
  co2DisplayLine(1, ventilationAlert ? "Fenetre OUVERTE" : String("Air: ") + airQuality(ppm));
}
} // namespace

void airQualitySetup() {
  pinMode(CO2_PIN, INPUT);
  pinMode(VENT_LED_PIN, OUTPUT);
  digitalWrite(VENT_LED_PIN, LOW);
  pinMode(CO2_BUZZER_PIN, OUTPUT);
  noTone(CO2_BUZZER_PIN);
  // La resolution ADC est commune aux modules, et reste a 12 bits.
  analogReadResolution(12);
  windowServo.setPeriodHertz(50);
  windowServo.attach(WINDOW_SERVO_PIN, 500, 2400);
  windowServo.write(WINDOW_CLOSED);
  co2DisplayLine(0, "CO2: initialisation");
  co2DisplayLine(1, "Fenetre FERMEE");
  Serial.println(F("[CO2] Module initialise (simulateur : potentiometre)."));
}

void airQualityLoop() {
  const uint32_t now = millis();
  updateWindow(now);
  updateBuzzer(now);
  if (now - lastRead < READ_INTERVAL_MS) return;
  lastRead = now;
  const int ppm = readCO2();
  updateAlert(ppm);
  if (abs(ppm - lastDisplayedPpm) >= 5 || ventilationAlert != lastDisplayedAlert) {
    showCO2(ppm);
    lastDisplayedPpm = ppm;
    lastDisplayedAlert = ventilationAlert;
  }
  Serial.print(F("[CO2] Concentration simulee=")); Serial.print(ppm);
  Serial.print(F(" ppm | Qualite=")); Serial.print(airQuality(ppm));
  Serial.print(F(" | Fenetre=")); Serial.println(ventilationAlert ? F("OUVERTE") : F("FERMEE"));
}
