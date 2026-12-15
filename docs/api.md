# API-Referenz

Alle Endpunkte liegen unter `https://eure-projektadresse/api/`. Sie sprechen JSON und antworten bei Fehlern mit `{"error": "Meldung"}` und passendem Statuscode.

Es gibt zwei Arten, sich auszuweisen:

| Wer | Header | Endpunkte |
| --- | --- | --- |
| **Gerät** | `X-Device-Key: mmad_…` | `api/device/…` |
| **Person in der Web-App** | `Authorization: Bearer …` (macht `mmaAuth.fetch` automatisch) | Geräteverwaltung, Dashboard, Messwerte, Ereignisse, Befehle |

## Dashboard und Leseseite

- `GET api/dashboard.php?device=3&bucket=30&limit=20` lädt Geräteliste, Messwerte, Ereignisse und Befehle gemeinsam. Pro Aktualisierung wird der Login einmal geprüft. Nur die Person, der das Gerät gehört, bekommt die Mitgliederliste.
- `PATCH api/devices.php` mit `{"id":3,"add":"u_…"}` oder `{"id":3,"remove":"u_…"}` verwaltet Teammitglieder über ihre MMA-ID.
- `GET api/demo.php?device=3` liefert ohne Login nur bei aktiver Demo den Namen und die Messwerte der letzten Stunde in 30-Sekunden-Fenstern. Keine Schreibzugriffe.
- `GET api/check.php` prüft während der Einrichtung die Installation. Deaktiviert mit `setup` auf `false`.

## Gemeinsame Regeln

**Zeit.** Zeiten reisen als Unix-Zeit in Millisekunden, wie `Date.now()` in JavaScript. In JavaScript wird daraus mit `new Date(t)` ein Datum. In der Datenbank liegen sie als `DATETIME(3)` in UTC.

**Namen** für Messgrössen (`metric`), Ereignisse (`type`) und Befehle (`name`): beginnen mit a–z, danach a–z, 0–9 oder `_`, höchstens 32 Zeichen. Gut: `co2`, `kraft_kg`, `tuer_offen`. Abgelehnt: `CO2`, `Kraft kg`, `tür`.

**Zusatzdaten** (`data` bei Ereignissen, `payload` bei Befehlen) sind beliebiges JSON bis 1000 Zeichen.

---

## Geräte-Endpunkte

### `POST api/device/ingest.php`: Messwerte und Ereignisse senden

```json
{
  "batch": "a3f9c2e1-17",
  "readings": [
    { "metric": "co2", "value": 812, "t": 1792152683568 },
    { "metric": "temperatur", "value": 22.4, "age_ms": 1500 },
    { "metric": "taste", "value": true }
  ],
  "events": [
    { "type": "co2_hoch", "data": { "ppm": 1034 }, "age_ms": 200 }
  ]
}
```

| Feld | Pflicht | Bedeutung |
| --- | --- | --- |
| `batch` | empfohlen | Paket-ID, 1–64 Zeichen. Kommt dieselbe ID nochmals, speichert der Server nichts doppelt. Die Clients in dieser Vorlage setzen sie automatisch. |
| `readings` | nein | Liste mit höchstens 500 Messwerten. `value` ist eine Zahl; `true`/`false` wird als 1/0 gespeichert. |
| `events` | nein | Liste mit höchstens 100 Ereignissen, `data` optional. |
| `t` | nein | Messzeit als Unix-Zeit in ms (Geräte mit Uhr: Pi, Laptop). Muss in den letzten 7 Tagen liegen. |
| `age_ms` | nein | Wie viele ms vor dem Senden gemessen wurde (Geräte ohne Uhr: ESP32). |

Ohne `t` und `age_ms` gilt der Empfangszeitpunkt. Das ganze Paket wird abgelehnt, wenn ein Eintrag fehlerhaft ist; die Meldung nennt die Stelle, z.B. `readings[3].value muss eine Zahl sein.`

**Antwort** `201` (bei bereits bekannter `batch`: `200` mit `"duplicate": true`):

```json
{
  "ok": true,
  "duplicate": false,
  "stored": { "readings": 3, "events": 1 },
  "commands": [
    { "id": 12, "name": "led", "payload": { "an": true }, "user_id": "u_k3x9…", "t": 1792152680000 }
  ],
  "server_time": 1792152683570
}
```

Die Antwort enthält gleich die offenen Befehle. Ein Gerät braucht also nur diesen einen Endpunkt, solange ihm die Reaktionszeit des Sendeintervalls reicht.

### `GET api/device/commands.php`: Befehle abholen

Für Geräte, die schneller reagieren sollen, als sie Daten senden. Antwort: `{"commands": [...], "server_time": …}`.

### `POST api/device/commands.php`: Befehl quittieren

```json
{ "id": 12, "ok": true, "result": "LED an" }
```

`ok: false` markiert den Befehl als fehlgeschlagen, `result` (max. 255 Zeichen) erscheint in der Web-App. Quittungen dürfen doppelt ankommen.

**Lebenslauf eines Befehls:** `pending` (wartet) → `delivered` (vom Gerät abgeholt) → `done` oder `failed`. Befehle bleiben offen, bis das Gerät sie quittiert: Geht eine Antwort verloren, bekommt das Gerät den Befehl nochmals. Nach 10 Minuten ohne Abholung: `expired` (einstellbar in `app/iot.php`).

---

## Web-Endpunkte

Aus dem Browser immer mit `mmaAuth.fetch(...)` aufrufen. Ihr seht eigene Geräte und solche, die jemand geteilt hat.

### `api/devices.php`: Geräte

| Methode | Body | Antwort |
| --- | --- | --- |
| `GET` | – | Liste der Geräte (siehe unten) |
| `POST` | `{"name": "Hangboard"}` | `201 {"device": {...}, "key": "mmad_…"}`. **Der Schlüssel kommt nur in dieser Antwort.** |
| `PATCH` | `{"id": 3, "name"?: "…", "demo"?: true, "new_key"?: true}` | `{"device": {...}, "key": "mmad_…" oder null}`. Nur für eigene Geräte. |
| `DELETE` | `{"id": 3}` | `{"ok": true}`, löscht auch alle Messwerte, Ereignisse und Befehle. Nur für eigene Geräte. |

```json
{
  "id": 3,
  "name": "Raumklima Atelier",
  "demo": false,
  "mine": true,
  "key_hint": "mmad_07e3…",
  "created": 1792152683554,
  "last_seen": 1792152701223,
  "online": true,
  "latest": {
    "co2": { "value": 812, "t": 1792152700000 },
    "temperatur": { "value": 22.4, "t": 1792152700000 }
  }
}
```

`online` heisst: Kontakt in den letzten 2 Minuten.

### `GET api/readings.php`: Zeitreihen

| Parameter | Standard | Bedeutung |
| --- | --- | --- |
| `device` | – | Geräte-ID (Pflicht) |
| `metric` | alle | nur diese Messgrösse |
| `from`, `to` | letzte Stunde | Zeitraum als Unix-Zeit in ms, höchstens 31 Tage |
| `bucket` | keiner | Werte in Zeitfenster von so vielen Sekunden zusammenfassen |

Rohwerte: `?device=3&metric=co2`

```json
{ "device": 3, "from": …, "to": …, "bucket": null, "truncated": false,
  "series": { "co2": [ { "t": 1792152683568, "value": 812 }, … ] } }
```

Zusammengefasst: `?device=3&bucket=60` liefert pro Minute Durchschnitt, Minimum, Maximum und Anzahl:

```json
{ "series": { "co2": [ { "t": 1792152660000, "avg": 805.5, "min": 798, "max": 812, "n": 6 }, … ] } }
```

Höchstens 5000 Punkte pro Abfrage. `truncated: true` heisst: Es gäbe mehr, nehmt einen grösseren `bucket`.

### `GET api/events.php`: Ereignisse

`?device=3` liefert die neuesten 50 der letzten 24 Stunden. Optional: `type`, `from`, `to`, `limit` (max. 500).

```json
[ { "id": 41, "type": "co2_hoch", "t": 1792152683568, "data": { "ppm": 1034 } } ]
```

### `api/commands.php`: Befehle senden

| Methode | Aufruf | Antwort |
| --- | --- | --- |
| `GET` | `?device=3` | letzte 30 Befehle mit `status`, `result`, `sent_by`, `t`, `delivered_t`, `done_t` |
| `POST` | `{"device": 3, "name": "led", "payload": {"an": true}}` | `201` mit dem neuen Befehl |

Befehle dürfen nur Besitzer und eingetragene Teammitglieder senden. Höchstens 50 offene Befehle pro Gerät.

---

## Mit curl testen

```bash
# Gerät: Messwert senden
curl -X POST https://eure-adresse/api/device/ingest.php \
  -H 'X-Device-Key: mmad_…' -H 'Content-Type: application/json' \
  -d '{"readings":[{"metric":"test","value":42}]}'

# Gerät: Befehle abholen
curl https://eure-adresse/api/device/commands.php -H 'X-Device-Key: mmad_…'
```

## Statuscodes

| Code | Bedeutung |
| --- | --- |
| `200`, `201` | Alles gut |
| `400` | Anfrage fehlerhaft, die Meldung sagt was |
| `401` | Login bzw. Geräteschlüssel fehlt oder ist ungültig |
| `403` | Erlaubt nur der Person, der das Gerät gehört (oder Token eines anderen Projekts) |
| `404` | Gerät oder Befehl nicht gefunden (auch bei fremden, nicht geteilten Geräten) |
| `405` | Falsche HTTP-Methode |
| `409` | Zu viele Geräte (20 pro Person) |
| `413`, `415` | Anfrage zu gross bzw. kein JSON |
| `429` | Zu viele offene Befehle |
| `500`, `503` | Server- bzw. Datenbankproblem, Details im PHP-Fehlerlog bei Hostpoint |
