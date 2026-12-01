// ============================================================
// PARTIE 01 - CONTROLE D'ACCES ET SURVEILLANCE ENVIRONNEMENTALE
// Modules existants : RFID, DHT22, LCD, servo et connexion
// au pont Python. Logique metier historique preservee.
// ============================================================

#include "access_environment.h"
#include "fire_safety.h"
#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <MFRC522.h>
#include "classroom_display.h"
#include <ESP32Servo.h>
#include <ArduinoJson.h>
#include <DHT.h>

// ================================================
// 1. CONFIGURATION WIFI ET PYTHON BRIDGE
// ================================================

// Reseau WiFi virtuel de Wokwi
const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASSWORD = "";

// Endpoint RFID du Python Bridge
const char* FUNCTION_URL =
    "http://host.wokwi.internal:8765/scan";

// Nouvel endpoint pour les mesures DHT22
const char* ENVIRONMENT_URL =
    "http://host.wokwi.internal:8765/environment";

// Salle utilisee dans le projet
const char* ROOM = "B12";

// ================================================
// 2. CONFIGURATION DES BROCHES ESP32
// ================================================

#define RFID_SS       5
#define RFID_RST      21

#define SERVO_PIN     13
#define GREEN_LED     16
#define RED_LED       17
#define BUZZER        27

// Nouveau capteur DHT22
#define DHT_PIN       4
#define DHT_TYPE      DHT22

// Intervalle entre deux mesures : 15 secondes
const unsigned long DHT_INTERVAL = 15000;

// ================================================
// 3. INITIALISATION DES COMPOSANTS
// ================================================

// Lecteur RFID
MFRC522 reader(RFID_SS, RFID_RST);

// LCD 16x2 : RS, E, D4, D5, D6, D7
// LCD 20x4 exclusif Partie 01, I2C 0x27 sur GPIO25/26.

// Servo de la PORTE partage logiquement par RFID et incendie.
// L'etat d'alerte est prioritaire sur toute fermeture RFID.
Servo door;

void show(String line1, String line2);

namespace {
bool safetyAlarmActive = false;

// Attente cooperative : surveiller le capteur MQ-2 et le bouton
// d'urgence pendant les temporisations historiques du RFID.
void waitWithSafety(unsigned long durationMs) {
  const unsigned long start = millis();
  while (millis() - start < durationMs) {
    fireSafetyLoop();
    delay(20);
  }
}
}

// Interface partagee : SEUL le servo de porte est commun.
// Un seul module detient physiquement la commande du servomoteur.
void accessEnvironmentSetSafetyAlarm(bool active) {
  if (safetyAlarmActive == active) return;
  safetyAlarmActive = active;
  if (active) {
    // Le verrou de securite garde la porte ouverte en permanence.
    // IMPORTANT : la LED rouge et le buzzer RFID ne sont PAS l'alarme.
    door.write(90);
    digitalWrite(GREEN_LED, LOW);
    digitalWrite(RED_LED, LOW);
    noTone(BUZZER);
    show("ALERTE INCENDIE", "PORTE OUVERTE");
    Serial.println(F("[SECURITE] Priorite incendie : porte ouverte"));
  } else {
    door.write(0);
    show("Smart Classroom", "AUTO mode");
    Serial.println(F("[SECURITE] Alarme levee : controle RFID restaure"));
  }
}

bool accessEnvironmentSafetyAlarmActive() {
  return safetyAlarmActive;
}


// Capteur de temperature et d'humidite
DHT dht(DHT_PIN, DHT_TYPE);

// Eviter les scans RFID repetes
unsigned long lastScan = 0;

// Gestion periodique du DHT22
unsigned long lastDHTRead = 0;

// ================================================
// 4. AFFICHAGE LCD
// ================================================

// Afficher deux lignes de 16 caracteres
void show(String line1, String line2) {

  // Afficheur 0x27 exclusif a la partie 01 ; le CO2 a son ecran 0x26.
  classroomDisplayLine(0, line1);
  classroomDisplayLine(1, line2);
}

// ================================================
// 5. LECTURE DE L'IDENTIFIANT RFID
// ================================================

// Exemple : 01:02:03:04 devient 01020304
String cardUID() {

  String uid = "";

  for (byte i = 0; i < reader.uid.size; i++) {

    if (reader.uid.uidByte[i] < 0x10) {
      uid += "0";
    }

    uid += String(reader.uid.uidByte[i], HEX);
  }

  uid.toUpperCase();

  return uid;
}

// ================================================
// 6. CONTROLE SERVO, LEDS ET BUZZER
// ================================================

void feedback(bool allowed) {

  // Ne jamais ecraser une alarme incendie active.
  if (safetyAlarmActive) return;

  digitalWrite(
    allowed ? GREEN_LED : RED_LED,
    HIGH
  );

  tone(
    BUZZER,
    allowed ? 950 : 220,
    allowed ? 130 : 400
  );

  if (allowed) {

    // Ouvrir la porte
    door.write(90);

    waitWithSafety(2500);

    // Une alarme incendie garde la porte ouverte.
    if (!safetyAlarmActive) door.write(0);

  } else {

    waitWithSafety(700);
  }

  if (!safetyAlarmActive) {
    digitalWrite(GREEN_LED, LOW);
    digitalWrite(RED_LED, LOW);
  }
}

// ================================================
// 7. CONNEXION WIFI
// ================================================

bool connectWiFi() {

  if (WiFi.status() == WL_CONNECTED) {
    return true;
  }

  show("Connecting WiFi", "...");

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD, 6);

  unsigned long start = millis();

  while (
    WiFi.status() != WL_CONNECTED &&
    millis() - start < 15000
  ) {
    delay(300);
  }

  bool connected =
      WiFi.status() == WL_CONNECTED;

  Serial.print("WiFi: ");

  Serial.println(
    connected ? "CONNECTED" : "FAILED"
  );

  if (connected) {

    Serial.print("ESP32 IP: ");
    Serial.println(WiFi.localIP());
  }

  return connected;
}

// ================================================
// 8. TEST DU PYTHON BRIDGE
// ================================================

bool testBridge() {

  IPAddress bridgeIP;

  if (
    WiFi.hostByName(
      "host.wokwi.internal",
      bridgeIP
    )
  ) {

    Serial.print("Bridge IP: ");
    Serial.println(bridgeIP);

  } else {

    Serial.println("Bridge DNS: FAILED");
    return false;
  }

  WiFiClient client;

  bool connected = client.connect(
    "host.wokwi.internal",  
    8765
  );

  Serial.print("Bridge TCP: ");

  Serial.println(
    connected ? "CONNECTED" : "FAILED"
  );

  client.stop();

  return connected;
}
''
// ================================================
// 9. COMMUNICATION RFID VIA PYTHON BRIDGE
// ================================================

enum AccessResult {
  ACCESS_GRANTED,
  ACCESS_DENIED,
  ACCESS_ERROR
};

// Envoyer UID + salle + direction AUTO
AccessResult checkAccess(
  String uid,
  String direction,
  String &message
) {

  if (!connectWiFi()) {

    message = "WiFi error";
    return ACCESS_ERROR;
  }

  WiFiClient client;
  HTTPClient http;

  http.setTimeout(15000);

  if (!http.begin(client, FUNCTION_URL)) {

    message = "Bridge error";
    return ACCESS_ERROR;
  }

  http.addHeader(
    "Content-Type",
    "application/json"
  );

  JsonDocument request;

  request["uid"] = uid;
  request["classroom"] = ROOM;
  request["direction"] = direction;

  String body;

  serializeJson(request, body);

  Serial.print("RFID UID: ");
  Serial.println(uid);

  Serial.print("Direction: ");
  Serial.println(direction);

  int status = http.POST(body);

  String response = http.getString();

  Serial.print("HTTP Status: ");
  Serial.println(status);

  if (status < 0) {

    Serial.print("HTTP Error: ");

    Serial.println(
      http.errorToString(status)
    );

    http.end();

    message = "Network error";

    return ACCESS_ERROR;
  }

  Serial.print("Server Response: ");
  Serial.println(response);

  http.end();

  JsonDocument result;

  DeserializationError error =
      deserializeJson(result, response);

  if (error) {

    message = "Invalid response";
    return ACCESS_ERROR;
  }

  if (status >= 500) {

    message = "Server error";
    return ACCESS_ERROR;
  }

  if (
    status == 200 &&
    result["ok"] == true
  ) {

    String personName =
        result["name"] | "Authorized";

    message = personName;

    return ACCESS_GRANTED;
  }

  if (result["ok"] == false) {

    message =
        result["reason"] | "Not allowed";

    return ACCESS_DENIED;
  }

  message = "Unknown error";

  return ACCESS_ERROR;
}

// ================================================
// 10. NOUVEAU : ENVOI DES MESURES DHT22
// ================================================

// Envoyer la temperature et l'humidite
// au Python Bridge au format JSON.
bool sendEnvironment(
  float temperature,
  float humidity
) {

  // Ne pas envoyer de valeurs invalides
  if (
    isnan(temperature) ||
    isnan(humidity)
  ) {

    Serial.println(
      "DHT22: Invalid measurements"
    );

    return false;
  }

  // Verifier la connexion WiFi
  if (!connectWiFi()) {

    Serial.println(
      "DHT22: WiFi unavailable"
    );

    return false;
  }

  WiFiClient client;
  HTTPClient http;

  http.setTimeout(5000);

  // Connexion au nouvel endpoint Python
  if (!http.begin(client, ENVIRONMENT_URL)) {

    Serial.println(
      "DHT22: Bridge connection error"
    );

    return false;
  }

  http.addHeader(
    "Content-Type",
    "application/json"
  );

  // Construire les donnees JSON
  JsonDocument request;

  request["classroom"] = ROOM;
  request["temperature"] = temperature;
  request["humidity"] = humidity;

  String body;

  serializeJson(request, body);

  Serial.print("DHT22 Request: ");
  Serial.println(body);

  // Envoyer la requete HTTP POST
  int status = http.POST(body);

  String response = http.getString();

  Serial.print("DHT22 HTTP Status: ");
  Serial.println(status);

  Serial.print("DHT22 Server Response: ");
  Serial.println(response);

  http.end();

  // La mesure est consideree comme transmise
  // uniquement si le serveur retourne 2xx.
  return status >= 200 && status < 300;
}

// ================================================
// 11. NOUVEAU : LECTURE PERIODIQUE DU DHT22
// ================================================

// Cette fonction peut etre appelee souvent.
// Elle effectue une lecture toutes les 15 secondes.
void updateEnvironment() {

  unsigned long now = millis();

  // Respecter l'intervalle entre deux mesures
  if (now - lastDHTRead < DHT_INTERVAL) {
    return;
  }

  lastDHTRead = now;

  // Lire le capteur
  float humidity = dht.readHumidity();

  float temperature = dht.readTemperature();

  // Verifier la validite des mesures
  if (
    isnan(temperature) ||
    isnan(humidity)
  ) {

    Serial.println(
      "DHT22: Sensor reading failed"
    );

    return;
  }

  // Afficher les mesures dans Serial Monitor
  Serial.println("---------------------------");

  Serial.print("Temperature: ");
  Serial.print(temperature, 1);
  Serial.println(" C");

  Serial.print("Humidity: ");
  Serial.print(humidity, 1);
  Serial.println(" %");

  Serial.println("---------------------------");

  // Envoyer les donnees au Python Bridge
  bool sent = sendEnvironment(
    temperature,
    humidity
  );

  if (sent) {

    Serial.println(
      "DHT22: Measurements sent"
    );

  } else {

    Serial.println(
      "DHT22: Measurements not sent"
    );
  }
}

// ================================================
// 12. INITIALISATION DU SYSTEME
// ================================================


// ============================================================
// POINTS D'ENTREE DU MODULE PRINCIPAL
// ============================================================
void accessEnvironmentSetup() {

  // Le port serie est initialise une seule fois dans main.cpp.

  // Signalisation exclusivement associee aux scans RFID.
  pinMode(GREEN_LED, OUTPUT);
  pinMode(RED_LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);

  // Initialisation du LCD
  classroomDisplaySetup();

  // Initialisation du lecteur RFID
  SPI.begin(18, 19, 23, RFID_SS);
  reader.PCD_Init();

  // Initialisation du servomoteur
  door.setPeriodHertz(50);
  door.attach(SERVO_PIN, 500, 2400);
  door.write(0);

  // NOUVEAU : initialisation du DHT22
  dht.begin();

  Serial.println("DHT22 initialized on GPIO 4");

  // Connexion WiFi
  if (connectWiFi()) {
    testBridge();
  }

  // Affichage de l'ecran d'accueil
  show("Smart Classroom", "AUTO mode");

  Serial.println("Smart Classroom ready.");
}

// ================================================
// 13. PROGRAMME PRINCIPAL
// ================================================

void accessEnvironmentLoop() {
  // En situation d'urgence, ne pas lancer de nouvel acces RFID
  // ni de requete DHT susceptible de retarder la securite.
  if (safetyAlarmActive) return;

  // ============================================
  // 1. NOUVEAU : MESURES DHT22
  // ============================================

  // Lire et envoyer les mesures periodiquement,
  // meme si aucune carte RFID n'est presente.
  updateEnvironment();

  // ============================================
  // 2. ATTENDRE UNE CARTE RFID
  // ============================================

  if (
    !reader.PICC_IsNewCardPresent() ||
    !reader.PICC_ReadCardSerial()
  ) {
    return;
  }

  // Lire l'identifiant de la carte
  String uid = cardUID();

  reader.PICC_HaltA();
  reader.PCD_StopCrypto1();

  // Eviter les doubles lectures rapides
  if (millis() - lastScan < 1500) {
    return;
  }

  lastScan = millis();

  show("RFID Detected", "Checking...");

  // ============================================
  // 3. VERIFICATION AUTOMATIQUE SUPABASE
  // ============================================

  String direction = "AUTO";
  String message;

  AccessResult result =
      checkAccess(uid, direction, message);

  // Une alarme peut apparaitre pendant la requete HTTP bloquante.
  // Verifier sa priorite avant d'afficher le resultat RFID.
  fireSafetyLoop();
  if (safetyAlarmActive) return;

  // ============================================
  // 4. CONTROLE DE LA PORTE ET AFFICHAGE
  // ============================================

  if (result == ACCESS_GRANTED) {

    // Afficher le nom de l'etudiant
    show("Access Granted", message);

    // Ouvrir et fermer la porte
    feedback(true);

    // Completer les 5 secondes d'affichage
    waitWithSafety(2500);

  } else if (result == ACCESS_DENIED) {

    show("Access Denied", message);

    feedback(false);

    waitWithSafety(1500);

  } else {

    show("Network Error", message);

    feedback(false);

    waitWithSafety(1500);
  }

  // ============================================
  // 5. RETOUR A L'ECRAN D'ACCUEIL
  // ============================================

  if (!safetyAlarmActive) {
    show("Smart Classroom", "AUTO mode");
  }
}