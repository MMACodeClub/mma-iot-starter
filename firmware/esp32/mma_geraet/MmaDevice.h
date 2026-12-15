// MmaDevice.h — Verbindung zwischen ESP32 und eurer PHP-API.
//
// Diese Datei müsst ihr nicht ändern. Was sie für euch erledigt:
//   - WLAN verbinden und nach Abbrüchen wieder verbinden
//   - Messwerte und Ereignisse im Speicher puffern
//   - gesammelt per HTTPS an api/device/ingest.php senden (Batching)
//   - bei Netzproblemen später nochmals senden, ohne Duplikate (Paket-ID)
//   - Befehle aus der Web-App abholen, euren Handler aufrufen und quittieren
//
// Der ESP32 hat keine Uhr. Deshalb schicken wir pro Wert «age_ms» mit:
// wie viele Millisekunden vor dem Senden er gemessen wurde. Der Server
// rechnet daraus die echte Zeit aus.
//
// Benötigt die Bibliothek «ArduinoJson» (Version 7) aus dem Bibliotheksverwalter.

#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

// Ein Befehl aus der Web-App.
struct MmaCommand {
  long id;
  const char* name;          // z.B. "led"
  JsonVariantConst payload;  // z.B. payload["an"] | false
  const char* userId;        // wer den Befehl gesendet hat (MMA-ID, z.B. "u_k3x9…")
};

// Euer Befehls-Handler: true = erledigt, false = fehlgeschlagen.
// In «result» könnt ihr eine kurze Antwort für die Web-App schreiben.
typedef bool (*MmaCommandHandler)(const MmaCommand& command, String& result);

class MmaDevice {
 public:
  static constexpr size_t MAX_READINGS = 300;   // so viele Messwerte puffert das Gerät offline
  static constexpr size_t MAX_EVENTS = 30;      // so viele Ereignisse
  static constexpr size_t BATCH_READINGS = 100; // höchstens so viele Messwerte pro Request
  static constexpr size_t BATCH_EVENTS = 20;

  // Verbindet das WLAN (wartet höchstens 15 s) und merkt sich die API.
  // rootCa: Root-Zertifikat eurer Domain als PEM-Text (siehe docs/geraet-esp32.md).
  void begin(const char* wifiSsid, const char* wifiPassword, const char* apiUrl,
             const char* deviceKey, const char* rootCa = "");

  // In jedem loop() aufrufen. Sendet, wenn das Upload-Intervall um ist.
  void loop();

  // Messwert puffern. metric: klein, a–z, 0–9, _ (z.B. "co2", "kraft_n").
  bool reading(const char* metric, float value);

  // Ereignis puffern, optional mit Details als JSON-Text, z.B. "{\"dauer_ms\":420}".
  bool event(const char* type, const char* jsonData = nullptr);

  void onCommand(MmaCommandHandler handler) { _handler = handler; }
  void setUploadInterval(uint32_t ms) { _uploadIntervalMs = ms; }
  void setCommandPollInterval(uint32_t ms) { _pollIntervalMs = ms; }  // 0 = nur beim Senden

  bool flush();  // sofort senden (blockiert, bis der Server antwortet)
  bool isOnline() const { return WiFi.status() == WL_CONNECTED && _lastRequestOk; }
  size_t buffered() const { return _readingCount + _eventCount; }

 private:
  struct Reading {
    char metric[33];
    float value;
    uint32_t ms;
  };
  struct Event {
    char type[33];
    char data[161];
    uint32_t ms;
  };

  Reading _readings[MAX_READINGS];
  size_t _readingHead = 0, _readingCount = 0;
  Event _events[MAX_EVENTS];
  size_t _eventHead = 0, _eventCount = 0;

  // Paket, das gesendet, aber noch nicht bestätigt wurde.
  char _batchId[24] = "";
  size_t _pendingReadings = 0, _pendingEvents = 0;
  uint32_t _bootId = 0, _batchCounter = 0;

  long _executed[16] = {0};  // zuletzt ausgeführte Befehle (falls eine Quittung verloren geht)
  size_t _executedNext = 0;

  const char* _ssid = "";
  const char* _password = "";
  String _apiUrl;
  const char* _key = "";
  bool _ready = false;
  WiFiClientSecure _tls;
  MmaCommandHandler _handler = nullptr;

  uint32_t _uploadIntervalMs = 10000;
  uint32_t _pollIntervalMs = 0;
  uint32_t _lastUpload = 0, _lastPoll = 0, _lastWifiAttempt = 0;
  bool _lastRequestOk = false;
  bool _busy = false;

  void _keepWifi();
  bool _sendBatch();
  bool _pollCommands();
  void _runCommands(JsonArrayConst commands);
  bool _wasExecuted(long id) const;
  void _dropPending();
  int _request(const char* path, const String* body, String& response);
  static bool _validName(const char* name);
};
