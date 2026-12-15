# Datenvertrag: Platz-Zähler

Vorausgefüllt für diese Challenge (Beispiel Velostand). Passt an, was bei euch anders ist, z.B. Mensa-Schlange oder Parkplatz, und lasst ihn an Tag 2 abnehmen. Der Simulator in diesem Ordner hält sich genau an diesen Vertrag.

## 1. Projekt

| | |
| --- | --- |
| **Team** | |
| **Projekt in einem Satz** | Eine Kamera mit KI zählt freie Plätze im Velostand; die Web-App zeigt die Belegung und sagt voraus, wann es eng wird. |
| **Wer nutzt die Web-App, wofür?** | Pendelnde: vor dem Losfahren sehen, ob es Platz hat; Hausdienst: Auslastung über Wochen |
| **Projektadresse** | `https://…` |

## 2. Geräte

| Name im Dashboard | Hardware | Wo steht es? | Sichtbarkeit |
| --- | --- | --- | --- |
| Velostand Nord | Raspberry Pi 5, Camera Module 3, optional AI HAT+, Gehäuse | Fenster mit Blick auf den Velostand | geteilt |

## 3. Messwerte (`readings`)

| `metric` | Einheit | Wertebereich | Messintervall | Sensor | Bemerkung |
| --- | --- | --- | --- | --- | --- |
| `belegt` | Anzahl | 0–Kapazität | 10 s | Kamera + Objekterkennung | geglättet: Median der letzten 3 Zählungen |
| `frei` | Anzahl | 0–Kapazität | 10 s | berechnet | `kapazitaet - belegt` |
| `konfidenz` | 0–1 | 0–1 | 10 s | Objekterkennung | mittlere Sicherheit der erkannten Velos, 2 Nachkommastellen |

**Sendeintervall:** gesammelt alle 10 s.

## 4. Ereignisse (`events`)

| `type` | Wann wird es ausgelöst? (Regel) | Felder in `data` | Beispiel |
| --- | --- | --- | --- |
| `ankunft` | geglättete Zahl steigt um 1 (pro Velo ein Ereignis), nur wenn `konfidenz` ≥ Schwelle | `belegt` | `{"belegt": 17}` |
| `abfahrt` | geglättete Zahl sinkt um 1 | `belegt` | `{"belegt": 16}` |
| `voll` | `belegt` erreicht die Kapazität | `belegt` | `{"belegt": 24}` |
| `wieder_frei` | nach `voll`: mindestens 2 Plätze frei (Hysterese) | `frei` | `{"frei": 2}` |

## 5. Befehle (`commands`)

| `name` | `payload` | Was passiert auf dem Gerät? | Antwort (`result`) |
| --- | --- | --- | --- |
| `kapazitaet` | `{"plaetze": 24}` | Anzahl Plätze setzen | «Kapazität 24 Plätze» |
| `zone` | `{"x1": 0.1, "y1": 0.4, "x2": 0.9, "y2": 1}` | Nur in diesem Bildausschnitt zählen (Anteile von Breite/Höhe) | «Zählzone 48 % des Bildes» |
| `schwelle` | `{"konfidenz": 0.5}` | Unsichere Zählungen lösen keine Ereignisse aus | «Ereignisse erst ab Konfidenz 0.5» |

**Wie schnell muss ein Befehl ankommen?** ☒ beim nächsten Senden reicht (bis 10 s) ☐ schneller

## 6. Was die Web-App daraus macht

- Live-Belegung mit Trend (füllt sich / leert sich)
- Prognose: «Wie voll ist es um 8:15?» aus den gleichen Wochentagen der letzten Wochen
- Persönlicher Alarm: «Ich komme um 7:50, sag mir, wenn es voll wird» (eigene Tabelle pro Person)
- Kalibrierseite für den Hausdienst: Kapazität und Zählzone setzen

## 7. Personen und Datenschutz

| Frage | Antwort |
| --- | --- |
| Welche Daten beziehen sich auf Personen? | Gerätedaten nicht. Persönliche Alarme der Angemeldeten. |
| Kamera oder Mikrofon im Spiel? Was verlässt das Gerät? | Kamera: **Bilder verlassen den Pi nie** und werden nicht gespeichert. Gesendet werden nur Zahlen. Das Modell sucht nur die Klasse «Velo», keine Personen. |
| Wer sieht welche Daten? | Belegung alle Angemeldeten, Alarme nur die Person selbst |
| Wie lange speichern wir? | Messwerte 60 Tage (für Prognosen), Ereignisse 30 Tage |
| Wie erfahren Betroffene davon? | Schild beim Velostand: Zweck, keine Bildspeicherung, Kontakt |

Kamera so ausrichten, dass sie nur den Velostand sieht, nicht den Gehweg. Standort mit der Lehrperson bzw. dem Hausdienst klären.

## 8. Abnahme

| | Datum | Name |
| --- | --- | --- |
| Team ist sich einig | | |
| Lehrperson hat abgenommen | | |
