#pragma once

// ============================================================
// PARTIE 01 : CONTROLE D'ACCES ET ENVIRONNEMENT
// Responsable : membre 01
// RFID, DHT22, LCD, gestion de la porte et pont Python.
// SEUL le servo de la PORTE est partage avec la PARTIE 03.
// La LED et le buzzer RFID restent propres a la PARTIE 01.
// ============================================================

void accessEnvironmentSetup();
void accessEnvironmentLoop();

// Commande prioritaire de la porte, partagee avec l'incendie.
void accessEnvironmentSetSafetyAlarm(bool active);
bool accessEnvironmentSafetyAlarmActive();
