#include <Arduino.h>
#include <Wire.h>
#include "classroom_display.h"

// ============================================================
// SERVICE DES AFFICHEURS I2C : PARTIES 01 ET 04
// Le partage du bus I2C n'implique PAS le partage du contenu.
// Chaque ecran possede son adresse et ses lignes propres.
// ============================================================
namespace {
constexpr uint8_t ACCESS_LCD_ADDR = 0x27;
constexpr uint8_t CO2_LCD_ADDR = 0x26;
constexpr uint8_t LCD_SDA_PIN = 25;
constexpr uint8_t LCD_SCL_PIN = 26;
constexpr uint8_t LCD_RS = 0x01;
constexpr uint8_t LCD_ENABLE = 0x04;
constexpr uint8_t LCD_BACKLIGHT = 0x08;
constexpr uint8_t ROW_STARTS[] = {0x00, 0x40, 0x14, 0x54};

void sendExpander(uint8_t addr, uint8_t value) {
  Wire.beginTransmission(addr);
  Wire.write(value | LCD_BACKLIGHT);
  Wire.endTransmission();
}

void pulseNibble(uint8_t addr, uint8_t nibble, uint8_t mode) {
  const uint8_t data = static_cast<uint8_t>((nibble & 0x0f) << 4) | mode;
  sendExpander(addr, data | LCD_ENABLE);
  delayMicroseconds(2);
  sendExpander(addr, data & ~LCD_ENABLE);
  delayMicroseconds(50);
}

void lcdByte(uint8_t addr, uint8_t data, bool isData) {
  const uint8_t mode = isData ? LCD_RS : 0;
  pulseNibble(addr, data >> 4, mode);
  pulseNibble(addr, data & 0x0f, mode);
}

void lcdCommand(uint8_t addr, uint8_t cmd) {
  lcdByte(addr, cmd, false);
  if (cmd == 0x01 || cmd == 0x02) delay(2);
}

void initScreen(uint8_t addr) {
  delay(50);
  pulseNibble(addr, 0x03, 0);
  delay(5);
  pulseNibble(addr, 0x03, 0);
  delayMicroseconds(150);
  pulseNibble(addr, 0x03, 0);
  pulseNibble(addr, 0x02, 0);
  lcdCommand(addr, 0x28); // Interface 4 bits, HD44780.
  lcdCommand(addr, 0x08);
  lcdCommand(addr, 0x01);
  lcdCommand(addr, 0x06);
  lcdCommand(addr, 0x0c);
}

void displayLine(uint8_t addr, uint8_t cols,
                 uint8_t maxRows, uint8_t row, const String &text) {
  if (row >= maxRows) return;
  lcdCommand(addr, 0x80 | ROW_STARTS[row]);
  for (uint8_t i = 0; i < cols; ++i) {
    lcdByte(addr, i < text.length() ? static_cast<uint8_t>(text[i]) : ' ', true);
  }
}
} // namespace

void classroomDisplaySetup() {
  Wire.begin(LCD_SDA_PIN, LCD_SCL_PIN);
  initScreen(ACCESS_LCD_ADDR);
  initScreen(CO2_LCD_ADDR);
  Serial.println(F("[LCD] Acces 0x27 et CO2 0x26 initialises"));
}

// Partie 01 : RFID + DHT22, ecran 20x4 dedie.
void classroomDisplayLine(uint8_t row, const String &text) {
  displayLine(ACCESS_LCD_ADDR, 20, 4, row, text);
}

// Partie 04 : CO2 + fenetre, ecran 16x2 dedie.
void co2DisplayLine(uint8_t row, const String &text) {
  displayLine(CO2_LCD_ADDR, 16, 2, row, text);
}
