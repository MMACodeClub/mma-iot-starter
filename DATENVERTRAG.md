# Datenvertrag

Der Vertrag zwischen Hardware-Duo und Web-Duo. Was hier steht, gilt: Das Gerät sendet genau diese Namen und Einheiten, die Web-App verlässt sich darauf. Ändert ihr etwas, ändert ihr zuerst diese Datei und sagt es den anderen.

Füllt ihn an **Tag 2** zu viert aus. Die grauen Beispielzeilen dürft ihr löschen.

## 1. Projekt

| | |
| --- | --- |
| **Team** | |
| **Projekt in einem Satz** | |
| **Wer nutzt die Web-App, wofür?** | |
| **Projektadresse** | `https://…` |

## 2. Geräte

| Name im Dashboard | Hardware | Wo steht es? | Sichtbarkeit |
| --- | --- | --- | --- |
| *Raumklima Atelier* | *ESP32-S3 + SCD41* | *Atelier, Fensterbank* | *geteilt* |
| | | | |

Sichtbarkeit: **privat** (nur die Person, die es gekoppelt hat) oder **geteilt** (eingetragene Teammitglieder sehen die Daten und dürfen Befehle senden).

## 3. Messwerte (`readings`)

Werte, die regelmässig gemessen werden. Eine Zeile pro Messgrösse.

| `metric` | Einheit | Wertebereich | Messintervall | Sensor | Bemerkung |
| --- | --- | --- | --- | --- | --- |
| *`co2`* | *ppm* | *400–5000* | *10 s* | *SCD41* | *ganze Zahl* |
| *`temperatur`* | *°C* | *-10–50* | *10 s* | *SCD41* | *1 Nachkommastelle* |
| | | | | | |

**Sendeintervall:** Das Gerät sendet gesammelt alle ___ Sekunden.

**Faustregel:** Mehr als ein paar Werte pro Sekunde gehören nicht in die Datenbank. Schnelle Signale wertet das Gerät selbst aus und meldet Ereignisse.

## 4. Ereignisse (`events`)

Was das Gerät erkannt hat. Hier steckt die Bedeutung.

| `type` | Wann wird es ausgelöst? (Regel) | Felder in `data` | Beispiel |
| --- | --- | --- | --- |
| *`co2_hoch`* | *CO₂ steigt über 1000 ppm (erst wieder nach `co2_ok`)* | *`ppm` (Zahl)* | *`{"ppm": 1034}`* |
| *`co2_ok`* | *CO₂ fällt unter 900 ppm (Hysterese)* | *`ppm` (Zahl)* | *`{"ppm": 870}`* |
| | | | |

## 5. Befehle (`commands`)

Was die Web-App dem Gerät sagen kann.

| `name` | `payload` | Was passiert auf dem Gerät? | Antwort (`result`) |
| --- | --- | --- | --- |
| *`lueften`* | *–* | *LED blinkt rot, bis Fenster offen erkannt* | *«Fenster auf, CO₂ 512 ppm»* |
| *`intervall`* | *`{"sekunden": 5}`* | *Messintervall ändern (0.5–3600 s)* | *«Messintervall jetzt 5 s»* |
| | | | |

**Wie schnell muss ein Befehl ankommen?** ☐ beim nächsten Senden reicht (bis 10 s) ☐ schneller: Befehle alle ___ s abholen

## 6. Was die Web-App daraus macht

Welche Auswertungen, Ansichten und Interaktionen baut ihr? (z.B. «Prognose: wann ist der Raum wieder unter 800 ppm», «persönliche Bestleistung pro Person»)

-
-

## 7. Personen und Datenschutz

| Frage | Antwort |
| --- | --- |
| Welche Daten beziehen sich auf Personen? | |
| Kamera oder Mikrofon im Spiel? Was verlässt das Gerät? | |
| Wer sieht welche Daten? | |
| Wie lange speichert ihr die Daten? | |
| Wie erfahren Betroffene davon? (z.B. Schild beim Gerät) | |

Checkliste: [docs/datenschutz.md](docs/datenschutz.md)

## 8. Abnahme

| | Datum | Name |
| --- | --- | --- |
| Team ist sich einig | | |
| Lehrperson hat abgenommen | | |

### Änderungen nach der Abnahme

| Datum | Was | Wer |
| --- | --- | --- |
| | | |
