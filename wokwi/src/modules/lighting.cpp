
#include <Arduino.h>
#include "lighting.h"

// ============================================================
// PARTIE 02 : GESTION INTELLIGENTE DE L'ECLAIRAGE
// ============================================================
// Fonctionnalites :
// - Detection de mouvement par capteur PIR.
// - Simulation de luminosite par potentiometre.
// - Adaptation continue de l'intensite des six LED.
// - Eclairage maximal en absence de lumiere naturelle.
// - Extinction lorsque la luminosite atteint son maximum.
// - Extinction automatique apres 30 s sans mouvement.
// - Commande PWM LEDC dediee a l'eclairage.
//
// Module independant du RFID, du DHT22, de Supabase
// et des autres fonctionnalites de la salle.
// ============================================================

namespace {

// ============================================================
// 1. CONFIGURATION DES BROCHES
// ============================================================

constexpr uint8_t LIGHT_PWM_PIN = 2;
constexpr uint8_t MOTION_PIN = 35;
constexpr uint8_t DAYLIGHT_SENSOR_PIN = 34;

// Canal PWM reserve a l'eclairage
constexpr uint8_t LIGHT_PWM_CHANNEL = 7;
constexpr uint32_t LIGHT_PWM_FREQUENCY = 5000;
constexpr uint8_t LIGHT_PWM_RESOLUTION = 8;

// ============================================================
// 2. CONFIGURATION DES TEMPORISATIONS
// ============================================================

// Duree avant extinction apres la derniere detection
constexpr uint32_t OCCUPANCY_TIMEOUT_MS = 5000UL;

// Intervalle entre deux lectures du potentiometre
constexpr uint32_t DAYLIGHT_SAMPLE_MS = 200UL;

// Intervalle entre deux pas de variation PWM
constexpr uint32_t BRIGHTNESS_STEP_MS = 10UL;

// Affichage de l'etat toutes les 2 secondes
constexpr uint32_t STATUS_INTERVAL_MS = 2000UL;

// ============================================================
// 3. CONFIGURATION DE LA LUMINOSITE
// ============================================================

// Luminosite simulee : 0 a 1000 lux
constexpr float MAX_SIMULATED_LUX = 1000.0f;

// PWM 8 bits : 0 = eteint, 255 = puissance maximale
constexpr uint8_t MIN_BRIGHTNESS = 0;
constexpr uint8_t MAX_BRIGHTNESS = 255;

// Filtrage leger des variations de luminosite
constexpr float FILTER_ALPHA = 0.35f;

// ============================================================
// 4. VARIABLES D'ETAT
// ============================================================

bool motionDetected = false;
bool occupied = false;
bool daylightInitialized = false;

float rawLux = 0.0f;
float filteredLux = 0.0f;

uint8_t daylightBrightness = 0;
uint8_t targetBrightness = 0;
uint8_t currentBrightness = 0;

uint32_t lastMotionTime = 0;
uint32_t lastDaylightSample = 0;
uint32_t lastBrightnessStep = 0;
uint32_t lastStatus = 0;

// ============================================================
// 5. COMMANDE PWM DES SIX LED
// ============================================================

// Les six LED partagent la meme commande PWM GPIO2.
// Le canal LEDC 7 est reserve a ce module.

void writeLighting(uint8_t brightness) {
  ledcWrite(LIGHT_PWM_PIN, brightness);
}

// ============================================================
// 6. LECTURE ET TRAITEMENT DE LA LUMINOSITE
// ============================================================

void updateDaylight(uint32_t now) {

  // Lecture periodique toutes les 200 ms
  if (now - lastDaylightSample < DAYLIGHT_SAMPLE_MS) {
    return;
  }

  lastDaylightSample = now;

  // Lecture analogique du potentiometre sur 12 bits
  int adcValue = analogRead(DAYLIGHT_SENSOR_PIN);

  // Conversion de la valeur ADC en luminosite simulee
  // ADC 0    ->   0 lux
  // ADC 4095 -> 1000 lux
  rawLux =
      adcValue * (MAX_SIMULATED_LUX / 4095.0f);

  // Application d'un filtre pour stabiliser
  // les variations de la mesure
  if (!daylightInitialized) {

    filteredLux = rawLux;
    daylightInitialized = true;

  } else {

    filteredLux +=
        FILTER_ALPHA * (rawLux - filteredLux);
  }

  // Limitation sur la plage complete 0 a 1000 lux
  float lux = constrain(
      filteredLux,
      0.0f,
      MAX_SIMULATED_LUX
  );

  // Conversion continue et inverse :
  //
  // 0 lux    -> PWM 255 -> 100 %
  // 250 lux  -> PWM 191 ->  75 %
  // 500 lux  -> PWM 128 ->  50 %
  // 750 lux  -> PWM  64 ->  25 %
  // 1000 lux -> PWM   0 ->   0 %
  //
  // Toutes les valeurs intermediaires
  // sont prises en compte automatiquement.

  float ratio = lux / MAX_SIMULATED_LUX;

  float brightness =
      MAX_BRIGHTNESS * (1.0f - ratio);

  daylightBrightness = static_cast<uint8_t>(
      constrain(
          brightness + 0.5f,
          static_cast<float>(MIN_BRIGHTNESS),
          static_cast<float>(MAX_BRIGHTNESS)
      )
  );
}

// ============================================================
// 7. DETECTION DE MOUVEMENT ET OCCUPATION
// ============================================================

void updateOccupancy(uint32_t now) {

  motionDetected =
      digitalRead(MOTION_PIN) == HIGH;

  // Toute detection de mouvement reactive la salle
  // et remet le compteur d'absence a zero.
  if (motionDetected) {

    lastMotionTime = now;
    occupied = true;

  } else if (
      occupied &&
      now - lastMotionTime >= OCCUPANCY_TIMEOUT_MS
  ) {

    // Aucune detection depuis 30 secondes :
    // la salle est consideree comme inoccupée.
    occupied = false;
  }
}

// ============================================================
// 8. ADAPTATION PROGRESSIVE DE L'ECLAIRAGE
// ============================================================

void updateLighting(uint32_t now) {

  // Salle inoccupée : extinction immediate
  if (!occupied) {

    targetBrightness = 0;
    currentBrightness = 0;

    writeLighting(0);

    lastBrightnessStep = now;
    return;
  }

  // Salle occupee : intensite inversement
  // proportionnelle a la lumiere naturelle.
  targetBrightness = daylightBrightness;

  uint32_t steps =
      (now - lastBrightnessStep) / BRIGHTNESS_STEP_MS;

  if (steps == 0) {
    return;
  }

  lastBrightnessStep = now;

  // Augmentation progressive de l'intensite
  if (currentBrightness < targetBrightness) {

    uint32_t difference =
        targetBrightness - currentBrightness;

    uint32_t increment =
        min(steps, difference);

    currentBrightness += increment;

  // Diminution progressive de l'intensite
  } else if (currentBrightness > targetBrightness) {

    uint32_t difference =
        currentBrightness - targetBrightness;

    uint32_t decrement =
        min(steps, difference);

    currentBrightness -= decrement;
  }

  // Appliquer le nouveau rapport cyclique PWM
  writeLighting(currentBrightness);
}

// ============================================================
// 9. AFFICHAGE DE L'ETAT DANS LE MONITEUR SERIE
// ============================================================

void printStatus(uint32_t now) {

  if (now - lastStatus < STATUS_INTERVAL_MS) {
    return;
  }

  lastStatus = now;

  int percentage =
      (currentBrightness * 100) / 255;

  Serial.print(F("[ECLAIRAGE] Lux="));
  Serial.print(filteredLux, 1);

  Serial.print(F(" | Mouvement="));
  Serial.print(
      motionDetected ? F("OUI") : F("NON")
  );

  Serial.print(F(" | Occupation="));
  Serial.print(
      occupied ? F("OUI") : F("NON")
  );

  Serial.print(F(" | PWM="));
  Serial.print(currentBrightness);

  Serial.print(F(" | Intensite="));
  Serial.print(percentage);
  Serial.print(F("%"));

  Serial.print(F(" | Cible="));
  Serial.println(targetBrightness);

  // Diagnostic du temps ecoule sans mouvement
  if (occupied && !motionDetected) {

    Serial.print(
        F("[DIAGNOSTIC] Absence depuis ")
    );

    Serial.print(
        (now - lastMotionTime) / 1000
    );

    Serial.println(F(" secondes"));
  }
}

} // namespace

// ============================================================
// 10. INITIALISATION DU MODULE D'ECLAIRAGE
// ============================================================

void lightingSetup() {

  // Configuration des entrees
  pinMode(MOTION_PIN, INPUT);
  pinMode(DAYLIGHT_SENSOR_PIN, INPUT);

  // Configuration LEDC pour Arduino ESP32 Core 3.x
  bool pwmReady = ledcAttachChannel(
      LIGHT_PWM_PIN,
      LIGHT_PWM_FREQUENCY,
      LIGHT_PWM_RESOLUTION,
      LIGHT_PWM_CHANNEL
  );

  if (!pwmReady) {
    Serial.println(
        F("[ECLAIRAGE] ERREUR : initialisation PWM.")
    );
  }

  // Initialement, toutes les LED sont eteintes
  writeLighting(0);

  // Lecture analogique sur 12 bits
  analogReadResolution(12);

  // Initialisation des variables d'etat
  occupied = false;
  motionDetected = false;
  daylightInitialized = false;

  currentBrightness = 0;
  targetBrightness = 0;
  daylightBrightness = 0;

  uint32_t now = millis();

  lastMotionTime = now;
  lastDaylightSample = now;
  lastBrightnessStep = now;
  lastStatus = now;

  Serial.println(
      F("[ECLAIRAGE] Module initialise.")
  );

  Serial.println(
      F("[ECLAIRAGE] PWM continu 0-100% actif.")
  );
}

// ============================================================
// 11. BOUCLE PRINCIPALE DU MODULE
// ============================================================

void lightingLoop() {

  uint32_t now = millis();

  // 1. Verifier la presence dans la salle
  updateOccupancy(now);

  // 2. Lire la luminosite simulee
  updateDaylight(now);

  // 3. Ajuster progressivement les six LED
  updateLighting(now);

  // 4. Afficher les informations de diagnostic
  printStatus(now);
}