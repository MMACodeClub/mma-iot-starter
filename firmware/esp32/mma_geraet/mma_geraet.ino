// mma_geraet.ino — Vorlage für euer ESP32-Gerät.
//
// Funktioniert ohne zusätzliche Hardware:
//   - Messwert:   rssi       WLAN-Signalstärke in dBm (bewegt das Board herum!)
//   - Ereignisse: taste      BOOT-Taste gedrückt, mit Dauer
//                 signal_schwach / signal_ok   mit Hysterese
//   - Befehle:    led {"an": true}, intervall {"sekunden": 5}, ping
//
// Eure Arbeit: die drei markierten Abschnitte durch euer Projekt ersetzen.
// Die Verbindung zur API erledigt MmaDevice.h für euch.

#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "secrets.h fehlt: Kopiere secrets.example.h nach secrets.h und trage WLAN und Geräteschlüssel ein."
#endif
#include "MmaDevice.h"

#ifndef LED_BUILTIN
#define LED_BUILTIN 2  // die meisten ESP32-DevKits haben die LED an GPIO 2
#endif

const int LED_PIN = LED_BUILTIN;
const int TASTE_PIN = 0;  // BOOT-Taste (ESP32-C3: 9)

MmaDevice device;
uint32_t messIntervallMs = 2000;
uint32_t letzteMessung = 0;

// ═══ 1. SENSOREN ════════════════════════════════════════════════════════════
// Messwerte puffern mit device.reading("name", wert). Gesendet wird automatisch.

bool signalSchwach = false;

void messen() {
  if (WiFi.status() != WL_CONNECTED) return;  // ohne WLAN gibt es keine Signalstärke
  int rssi = WiFi.RSSI();
  device.reading("rssi", rssi);

  // Beispiel für einen Analogsensor, z.B. Fotowiderstand an GPIO 34:
  // device.reading("licht", analogRead(34));

  // ═══ 2. EREIGNISSE ══════════════════════════════════════════════════════════
  // Bedeutung statt Rohwerte: Was ist passiert? Mit Hysterese, damit nichts flackert:
  // Alarm unter -75 dBm, Entwarnung erst über -70 dBm.
  char details[32];
  snprintf(details, sizeof(details), "{\"dbm\":%d}", rssi);
  if (!signalSchwach && rssi < -75) {
    signalSchwach = true;
    device.event("signal_schwach", details);
  } else if (signalSchwach && rssi > -70) {
    signalSchwach = false;
    device.event("signal_ok", details);
  }
}

// Tasten entprellen: Ein Tastendruck zählt erst, wenn er 30 ms stabil ist.
bool tasteGedrueckt = false;
uint32_t tasteSeit = 0, tasteWechsel = 0;

void tasteLesen() {
  bool jetzt = digitalRead(TASTE_PIN) == LOW;  // BOOT-Taste zieht auf LOW
  if (jetzt != tasteGedrueckt && millis() - tasteWechsel > 30) {
    tasteWechsel = millis();
    tasteGedrueckt = jetzt;
    if (jetzt) {
      tasteSeit = millis();
    } else {
      char details[32];
      snprintf(details, sizeof(details), "{\"dauer_ms\":%lu}", (unsigned long)(millis() - tasteSeit));
      device.event("taste", details);
      Serial.printf("🔘 Taste: %s\n", details);
    }
  }
}

// ═══ 3. BEFEHLE ═════════════════════════════════════════════════════════════
// Kommen aus der Web-App. true = erledigt, false = fehlgeschlagen.
// In «result» schreibt ihr eine kurze Antwort, die die Web-App anzeigt.

bool befehl(const MmaCommand& cmd, String& result) {
  if (strcmp(cmd.name, "led") == 0) {
    bool an = cmd.payload["an"] | false;
    digitalWrite(LED_PIN, an ? HIGH : LOW);
    result = an ? "LED an" : "LED aus";
    return true;
  }
  if (strcmp(cmd.name, "intervall") == 0) {
    float sekunden = cmd.payload["sekunden"] | 0.0f;
    if (sekunden < 0.5f || sekunden > 3600.0f) {
      result = "sekunden muss zwischen 0.5 und 3600 liegen";
      return false;
    }
    messIntervallMs = (uint32_t)(sekunden * 1000);
    result = "Messintervall jetzt " + String(sekunden, 1) + " s";
    return true;
  }
  if (strcmp(cmd.name, "ping") == 0) {
    result = "pong";
    return true;
  }
  result = String("Unbekannter Befehl: ") + cmd.name;
  return false;
}

// ═══ Start und Hauptschleife ════════════════════════════════════════════════

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("\n🚀 MMA-Gerät startet");
  pinMode(LED_PIN, OUTPUT);
  pinMode(TASTE_PIN, INPUT_PULLUP);

  device.setUploadInterval(10000);  // alle 10 s senden
  device.setCommandPollInterval(0); // Befehle nur beim Senden abholen (z.B. 2000 für schnellere Reaktion)
  device.onCommand(befehl);
  device.begin(WIFI_SSID, WIFI_PASSWORD, MMA_API_URL, MMA_DEVICE_KEY, MMA_ROOT_CA);
}

void loop() {
  tasteLesen();
  if (millis() - letzteMessung >= messIntervallMs) {
    letzteMessung = millis();
    messen();
  }
  device.loop();  // sendet und holt Befehle, wenn es Zeit ist
}
