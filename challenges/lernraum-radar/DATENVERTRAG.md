# Datenvertrag: Lernraum-Radar

Vorausgefüllt für diese Challenge. Passt an, was bei euch anders ist, und lasst ihn an Tag 2 abnehmen. Der Simulator in diesem Ordner hält sich genau an diesen Vertrag.

## 1. Projekt

| | |
| --- | --- |
| **Team** | |
| **Projekt in einem Satz** | Sensoren in mehreren Räumen messen Lautstärke und Luft; die Web-App sagt jeder Person, wo sie jetzt am besten lernen kann. |
| **Wer nutzt die Web-App, wofür?** | Studierende: ruhigen Raum finden, Fokuszeiten starten; Raumverantwortliche: Lüften und Lärm im Blick |
| **Projektadresse** | `https://…` |

## 2. Geräte

| Name im Dashboard | Hardware | Wo steht es? | Sichtbarkeit |
| --- | --- | --- | --- |
| Lernraum A | ESP32-S3, INMP441 (I²S-Mikrofon), SCD41 (CO₂/Temperatur/Feuchte), LED-Ring WS2812 (12 LEDs) | Raum A, Regal auf Kopfhöhe | geteilt |
| Lernraum B | dito | Raum B | geteilt |

## 3. Messwerte (`readings`)

| `metric` | Einheit | Wertebereich | Messintervall | Sensor | Bemerkung |
| --- | --- | --- | --- | --- | --- |
| `schall_db` | dB (relativ, nicht kalibriert) | 25–110 | 2 s | INMP441 | Mittelwert (RMS) über 2 s, 1 Nachkommastelle |
| `co2` | ppm | 400–5000 | 10 s | SCD41 | ganze Zahl |
| `temperatur` | °C | 10–40 | 10 s | SCD41 | 1 Nachkommastelle |
| `feuchte` | % rel. | 0–100 | 10 s | SCD41 | ganze Zahl |

**Sendeintervall:** gesammelt alle 10 s.

## 4. Ereignisse (`events`)

| `type` | Wann wird es ausgelöst? (Regel) | Felder in `data` | Beispiel |
| --- | --- | --- | --- |
| `laut` | 2 Messungen hintereinander über `laut_db` (Standard 62 dB) | `db_max` | `{"db_max": 68.4}` |
| `wieder_ruhig` | nach `laut`: Messung unter `laut_db` − 5 dB | `dauer_s`, `db_max` | `{"dauer_s": 42, "db_max": 71.2}` |
| `co2_hoch` | CO₂ über `co2_ppm` (Standard 1000) | `ppm` | `{"ppm": 1012}` |
| `co2_ok` | nach `co2_hoch`: CO₂ unter `co2_ppm` − 100 | `ppm` | `{"ppm": 884}` |
| `fokus_ende` | Fokuszeit abgelaufen | `minuten`, `mittel_db` | `{"minuten": 25, "mittel_db": 41.3}` |

## 5. Befehle (`commands`)

| `name` | `payload` | Was passiert auf dem Gerät? | Antwort (`result`) |
| --- | --- | --- | --- |
| `ampel` | `{"farbe": "gruen"}` (`gruen`, `gelb`, `rot`, `aus`) | LED-Ring leuchtet in der Farbe | «Ampel gruen» |
| `fokus` | `{"minuten": 25}` (1–120) | LED-Ring pulsiert langsam, Gerät misst Mittel der Lautstärke | «Fokuszeit 25 min gestartet» |
| `schwellen` | `{"laut_db": 62, "co2_ppm": 1000}` | Schwellen für Ereignisse ändern | «Schwellen: laut ab 62 dB, CO₂ ab 1000 ppm» |

**Wie schnell muss ein Befehl ankommen?** ☒ beim nächsten Senden reicht (bis 10 s) ☐ schneller

## 6. Was die Web-App daraus macht

- «Wo lerne ich jetzt?»: Räume sortiert nach den persönlichen Vorlieben (eigene Tabelle: maximale Lautstärke, CO₂-Grenze pro Person)
- Prognose für die nächste Stunde aus dem Tagesprofil der letzten Tage (gleicher Wochentag, gleiche Uhrzeit)
- Fokuszeit starten, danach Auswertung: Wie ruhig war es wirklich?
- Ampel automatisch setzen, z.B. rot bei `co2_hoch`

## 7. Personen und Datenschutz

| Frage | Antwort |
| --- | --- |
| Welche Daten beziehen sich auf Personen? | Nur Vorlieben und Fokuszeiten der Angemeldeten. Raumdaten sind nicht personenbezogen, verraten aber, wann jemand da ist. |
| Kamera oder Mikrofon im Spiel? Was verlässt das Gerät? | Mikrofon: **Nur der Pegel** verlässt das Gerät. Audio wird weder gespeichert noch gesendet, keine Spracherkennung. |
| Wer sieht welche Daten? | Raumdaten alle Angemeldeten, Vorlieben nur die Person selbst |
| Wie lange speichern wir? | Rohwerte 30 Tage, danach nur Stundenmittel |
| Wie erfahren Betroffene davon? | Schild am Gerät: «Hier wird Lautstärke gemessen, kein Ton aufgezeichnet» |

## 8. Abnahme

| | Datum | Name |
| --- | --- | --- |
| Team ist sich einig | | |
| Lehrperson hat abgenommen | | |
