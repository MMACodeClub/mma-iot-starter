// MmaDevice.cpp — siehe MmaDevice.h. Diese Datei müsst ihr nicht ändern.

#include "MmaDevice.h"

void MmaDevice::begin(const char* wifiSsid, const char* wifiPassword, const char* apiUrl,
                      const char* deviceKey, const char* rootCa) {
  _ssid = wifiSsid;
  _password = wifiPassword;
  _key = deviceKey;
  _bootId = (uint32_t)random(0x7FFFFFFF);  // ESP32: echte Zufallszahl aus der Hardware

  // API-Adresse immer mit /api/ am Ende, egal wie sie eingetragen wurde.
  _apiUrl = apiUrl;
  while (_apiUrl.endsWith("/")) _apiUrl.remove(_apiUrl.length() - 1);
  if (!_apiUrl.endsWith("/api")) _apiUrl += "/api";
  _apiUrl += "/";
  _ready = _apiUrl.startsWith("https://") && rootCa && rootCa[0];

  if (strncmp(_key, "mmad_", 5) != 0 || strlen(_key) != 45) {
    Serial.println("🔑 MMA_DEVICE_KEY sieht falsch aus. Er beginnt mit mmad_ und kommt aus der Web-App.");
  }
  if (_ready) {
    _tls.setCACert(rootCa);
    configTime(0, 0, "pool.ntp.org", "time.cloudflare.com");
  } else {
    Serial.println("HTTPS und MMA_ROOT_CA in secrets.h einrichten. Bis dahin bleiben Daten lokal.");
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(_ssid, _password);
  Serial.printf("📶 Verbinde mit WLAN «%s»", _ssid);
  uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
    delay(500);
    Serial.print('.');
  }
  _lastWifiAttempt = millis();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf(" verbunden, IP %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println(" noch nicht verbunden. Ich messe trotzdem und versuche es weiter.");
  }
  Serial.printf("📡 Sende alle %lu s an %s\n", (unsigned long)(_uploadIntervalMs / 1000), _apiUrl.c_str());
  _lastUpload = millis() - _uploadIntervalMs;  // gleich beim ersten loop() melden
}

void MmaDevice::loop() {
  _keepWifi();
  uint32_t now = millis();
  if (now - _lastUpload >= _uploadIntervalMs) {
    _lastUpload = now;
    flush();
  }
  if (_pollIntervalMs > 0 && now - _lastPoll >= _pollIntervalMs) {
    _lastPoll = now;
    if (WiFi.status() == WL_CONNECTED && !_busy) _pollCommands();
  }
}

void MmaDevice::_keepWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - _lastWifiAttempt < 10000) return;
  _lastWifiAttempt = millis();
  Serial.println("📶 WLAN weg, verbinde neu …");
  WiFi.disconnect();
  WiFi.begin(_ssid, _password);
}

bool MmaDevice::_validName(const char* name) {
  size_t length = strlen(name);
  if (length < 1 || length > 32 || name[0] < 'a' || name[0] > 'z') return false;
  for (size_t i = 0; i < length; i++) {
    char c = name[i];
    if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_')) return false;
  }
  return true;
}

bool MmaDevice::reading(const char* metric, float value) {
  if (!_validName(metric)) {
    Serial.printf("❌ Ungültiger Name «%s»: klein, a–z, 0–9, _ und höchstens 32 Zeichen.\n", metric);
    return false;
  }
  if (isnan(value) || isinf(value)) {
    Serial.printf("❌ Messwert für «%s» ist keine Zahl (Sensor nicht angeschlossen?).\n", metric);
    return false;
  }
  if (_readingCount == MAX_READINGS) {
    // Puffer voll: ältesten Wert opfern. Das laufende Paket ändert sich dadurch,
    // also bekommt es beim nächsten Senden eine neue ID.
    _readingHead = (_readingHead + 1) % MAX_READINGS;
    _readingCount--;
    if (_pendingReadings > 0) {
      _batchId[0] = '\0';
      _pendingReadings = 0;
      _pendingEvents = 0;
    }
    Serial.println("⚠️  Puffer voll: ältester Messwert verworfen.");
  }
  Reading& slot = _readings[(_readingHead + _readingCount) % MAX_READINGS];
  strlcpy(slot.metric, metric, sizeof(slot.metric));
  slot.value = value;
  slot.ms = millis();
  _readingCount++;
  return true;
}

bool MmaDevice::event(const char* type, const char* jsonData) {
  if (!_validName(type)) {
    Serial.printf("❌ Ungültiger Ereignisname «%s».\n", type);
    return false;
  }
  if (jsonData != nullptr && jsonData[0] != '\0') {
    JsonDocument check;
    if (strlen(jsonData) >= sizeof(Event::data) || deserializeJson(check, jsonData)) {
      Serial.printf("❌ Details zu «%s» sind kein gültiges JSON oder länger als 160 Zeichen.\n", type);
      return false;
    }
  }
  if (_eventCount == MAX_EVENTS) {
    _eventHead = (_eventHead + 1) % MAX_EVENTS;
    _eventCount--;
    if (_pendingEvents > 0) {
      _batchId[0] = '\0';
      _pendingReadings = 0;
      _pendingEvents = 0;
    }
    Serial.println("⚠️  Ereignis-Puffer voll: ältestes Ereignis verworfen.");
  }
  Event& slot = _events[(_eventHead + _eventCount) % MAX_EVENTS];
  strlcpy(slot.type, type, sizeof(slot.type));
  strlcpy(slot.data, jsonData != nullptr ? jsonData : "", sizeof(slot.data));
  slot.ms = millis();
  _eventCount++;
  return true;
}

bool MmaDevice::flush() {
  if (_busy || WiFi.status() != WL_CONNECTED) return false;
  _busy = true;
  bool ok = true;
  if (_readingCount == 0 && _eventCount == 0) {
    ok = _pollCommands();  // nichts zu senden: nur Befehle holen, hält das Gerät «online»
  } else {
    // Höchstens 3 Pakete pro Durchgang, damit loop() nicht zu lange blockiert.
    for (int i = 0; i < 3 && ok && (_readingCount > 0 || _eventCount > 0); i++) ok = _sendBatch();
  }
  _busy = false;
  return ok;
}

bool MmaDevice::_sendBatch() {
  if (_batchId[0] == '\0') {
    // Neues Paket: die ältesten Einträge, neue ID. Ein fehlgeschlagenes Paket wird
    // unverändert mit derselben ID nochmals gesendet: So erkennt der Server Duplikate.
    snprintf(_batchId, sizeof(_batchId), "%08lx-%lu", (unsigned long)_bootId, (unsigned long)++_batchCounter);
    _pendingReadings = _readingCount < BATCH_READINGS ? _readingCount : BATCH_READINGS;
    _pendingEvents = _eventCount < BATCH_EVENTS ? _eventCount : BATCH_EVENTS;
  }

  JsonDocument doc;
  doc["batch"] = _batchId;
  uint32_t now = millis();
  JsonArray readings = doc["readings"].to<JsonArray>();
  for (size_t i = 0; i < _pendingReadings; i++) {
    const Reading& r = _readings[(_readingHead + i) % MAX_READINGS];
    JsonObject item = readings.add<JsonObject>();
    item["metric"] = r.metric;
    item["value"] = r.value;
    item["age_ms"] = now - r.ms;
  }
  JsonArray events = doc["events"].to<JsonArray>();
  for (size_t i = 0; i < _pendingEvents; i++) {
    const Event& e = _events[(_eventHead + i) % MAX_EVENTS];
    JsonObject item = events.add<JsonObject>();
    item["type"] = e.type;
    if (e.data[0] != '\0') item["data"] = serialized(e.data);
    item["age_ms"] = now - e.ms;
  }
  String body;
  serializeJson(doc, body);

  String response;
  int status = _request("device/ingest.php", &body, response);
  if (status == 200 || status == 201) {
    Serial.printf("✅ %u %s, %u %s gesendet\n", (unsigned)_pendingReadings, _pendingReadings == 1 ? "Messwert" : "Messwerte",
                  (unsigned)_pendingEvents, _pendingEvents == 1 ? "Ereignis" : "Ereignisse");
    _dropPending();
    JsonDocument answer;
    if (!deserializeJson(answer, response)) _runCommands(answer["commands"].as<JsonArrayConst>());
    return true;
  }
  if (status == 400 || status == 413 || status == 415) {
    // Der Server lehnt das Paket ab. Nochmals senden bringt nichts.
    Serial.printf("❌ Paket verworfen (%d): %s\n", status, response.c_str());
    _dropPending();
    return true;
  }
  Serial.printf("⏳ Senden fehlgeschlagen (%d). %u Werte warten auf den nächsten Versuch.\n", status, (unsigned)buffered());
  return false;
}

void MmaDevice::_dropPending() {
  _readingHead = (_readingHead + _pendingReadings) % MAX_READINGS;
  _readingCount -= _pendingReadings;
  _eventHead = (_eventHead + _pendingEvents) % MAX_EVENTS;
  _eventCount -= _pendingEvents;
  _pendingReadings = 0;
  _pendingEvents = 0;
  _batchId[0] = '\0';
}

bool MmaDevice::_pollCommands() {
  String response;
  int status = _request("device/commands.php", nullptr, response);
  if (status != 200) return false;
  JsonDocument answer;
  if (!deserializeJson(answer, response)) _runCommands(answer["commands"].as<JsonArrayConst>());
  return true;
}

bool MmaDevice::_wasExecuted(long id) const {
  for (long done : _executed) {
    if (done == id) return true;
  }
  return false;
}

void MmaDevice::_runCommands(JsonArrayConst commands) {
  for (JsonObjectConst command : commands) {
    long id = command["id"] | 0L;
    const char* name = command["name"] | "";
    bool ok = true;
    String result;
    if (_wasExecuted(id)) {
      result = "bereits ausgeführt";  // Quittung ging verloren: nur nochmals quittieren
    } else {
      Serial.printf("📥 Befehl «%s»\n", name);
      if (_handler != nullptr) {
        MmaCommand cmd = {id, name, command["payload"], command["user_id"] | ""};
        ok = _handler(cmd, result);
      } else {
        ok = false;
        result = "Kein Befehls-Handler (device.onCommand)";
      }
      if (!ok) Serial.printf("⚠️  Befehl «%s» fehlgeschlagen: %s\n", name, result.c_str());
      _executed[_executedNext] = id;
      _executedNext = (_executedNext + 1) % (sizeof(_executed) / sizeof(_executed[0]));
    }
    JsonDocument ack;
    ack["id"] = id;
    ack["ok"] = ok;
    if (result.length() > 0) ack["result"] = result.substring(0, 255);
    String body;
    serializeJson(ack, body);
    String ignored;
    _request("device/commands.php", &body, ignored);
  }
}

int MmaDevice::_request(const char* path, const String* body, String& response) {
  if (!_ready) return -1;
  HTTPClient http;
  String url = _apiUrl + path;
  bool started = http.begin(_tls, url);
  if (!started) {
    _lastRequestOk = false;
    Serial.printf("❌ Ungültige Adresse: %s\n", url.c_str());
    return -1;
  }
  http.setTimeout(8000);
  http.addHeader("X-Device-Key", _key);
  int status;
  if (body != nullptr) {
    http.addHeader("Content-Type", "application/json");
    status = http.POST(*body);
  } else {
    status = http.GET();
  }
  if (status > 0) {
    response = http.getString();
  } else {
    Serial.printf("⏳ Keine Verbindung zum Server: %s\n", http.errorToString(status).c_str());
  }
  http.end();
  if (status == 401) Serial.println("🔑 Der Server kennt diesen Geräteschlüssel nicht. Prüfe MMA_DEVICE_KEY in secrets.h.");
  _lastRequestOk = status >= 200 && status < 300;
  return status;
}
