# Datenvertrag: Spur-Logger

Vorausgefüllt für diese Challenge. Passt an, was bei euch anders ist, und lasst ihn an Tag 2 abnehmen. Der Simulator in diesem Ordner hält sich genau an diesen Vertrag.

## 1. Projekt

| | |
| --- | --- |
| **Team** | |
| **Projekt in einem Satz** | Ein Logger fährt mit (Velo, Ski, Wandern), zeichnet die Spur auch ohne Netz auf, erkennt Sprünge und Stürze und liefert alles nach, sobald er wieder online ist. |
| **Wer nutzt die Web-App, wofür?** | Die Person mit dem Logger: Touren auf der Karte, Höhenprofil, Statistik; ausgewählte Touren teilen |
| **Projektadresse** | `https://…` |

## 2. Geräte

| Name im Dashboard | Hardware | Wo steht es? | Sichtbarkeit |
| --- | --- | --- | --- |
| Spur-Logger Lea | ESP32 mit GNSS-Modul (NEO-M8N), Barometer BMP280, Beschleunigungssensor MPU-6050, LiPo-Akku. Alternative: Raspberry Pi Zero 2 W mit USB-GNSS | am Lenker bzw. im Rucksack | **privat** |

## 3. Messwerte (`readings`)

| `metric` | Einheit | Wertebereich | Messintervall | Sensor | Bemerkung |
| --- | --- | --- | --- | --- | --- |
| `lat` | Grad | 45–48 | 5 s | GNSS | 6 Nachkommastellen (ESP32-`float`: auf ca. 0,5 m genau) |
| `lon` | Grad | 5–11 | 5 s | GNSS | 6 Nachkommastellen |
| `hoehe_m` | m ü. M. | 0–4500 | 5 s | Barometer, beim Start auf GNSS-Höhe gesetzt | 1 Nachkommastelle |
| `kmh` | km/h | 0–120 | 5 s | GNSS | 1 Nachkommastelle |

**Sendeintervall:** gesammelt alle 10 s, **wenn Netz da ist**. Offline puffert das Gerät die ganze Tour.

## 4. Ereignisse (`events`)

| `type` | Wann wird es ausgelöst? (Regel) | Felder in `data` | Beispiel |
| --- | --- | --- | --- |
| `tour_start` | Befehl `tour_start` oder Knopf am Gerät | `modus` | `{"modus": "velo"}` |
| `pause` | mindestens 30 s unter 1 km/h, gemeldet beim Weiterfahren | `dauer_s` | `{"dauer_s": 340}` |
| `sprung` | Beschleunigung unter 0,3 g länger als 150 ms (fast schwerelos) | `airtime_ms` | `{"airtime_ms": 420}` |
| `sturz` | Spitze über 4 g, danach 5 s fast keine Bewegung | `g_max` | `{"g_max": 5.8}` |
| `tour_ende` | Befehl `tour_ende` oder Knopf | `distanz_km`, `hoehenmeter`, `dauer_min`, `modus` | `{"distanz_km": 23.4, "hoehenmeter": 612, "dauer_min": 84, "modus": "velo"}` |

Distanz zählt nur bei Bewegung über 1 km/h. Höhenmeter zählen mit 3 m Hysterese, sonst addiert sich das Rauschen.

## 5. Befehle (`commands`)

| `name` | `payload` | Was passiert auf dem Gerät? | Antwort (`result`) |
| --- | --- | --- | --- |
| `tour_start` | `{"modus": "velo"}` (`velo`, `wandern`, `ski`) | neue Tour, Zähler auf 0 | «Tour gestartet (velo)» |
| `tour_ende` | – | Tour abschliessen, Zusammenfassung senden | «23.4 km, 612 Hm, 84 min» |
| `modus` | `{"name": "ski"}` | Schwellen für Sprung/Pause anpassen | «Modus ski» |
| `intervall` | `{"sekunden": 5}` (1–300) | GPS-Messintervall | «GPS-Intervall 5 s» |

**Wie schnell muss ein Befehl ankommen?** ☒ beim nächsten Senden reicht (Gerät ist oft offline) ☐ schneller

## 6. Was die Web-App daraus macht

- Touren als Liste und auf der Karte (Leaflet mit OpenStreetMap), Punkte aus `lat`/`lon` mit gleichem Zeitstempel
- Höhenprofil, Tempo-Verlauf, Pausen, Sprünge und Stürze als Markierungen
- Statistik pro Woche, persönliche Rekorde
- Einzelne Tour teilen (eigene Tabelle mit geteilten Touren), Start und Ziel dabei ausblenden

## 7. Personen und Datenschutz

| Frage | Antwort |
| --- | --- |
| Welche Daten beziehen sich auf Personen? | **Alles.** Standortdaten verraten Wohnort, Arbeitsweg und Gewohnheiten. |
| Kamera oder Mikrofon im Spiel? Was verlässt das Gerät? | Nein |
| Wer sieht welche Daten? | Nur die Person (Gerät privat). Geteilte Touren ohne die ersten und letzten 300 m. |
| Wie lange speichern wir? | Bis die Person sie löscht, spätestens Semesterende |
| Wie erfahren Betroffene davon? | Es ist die eigene Person. Wer mitfährt und erfasst werden könnte: keine. |

## 8. Abnahme

| | Datum | Name |
| --- | --- | --- |
| Team ist sich einig | | |
| Lehrperson hat abgenommen | | |
