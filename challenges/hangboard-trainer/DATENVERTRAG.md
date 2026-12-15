# Datenvertrag: Hangboard-Trainer

Vorausgefüllt für diese Challenge. Passt an, was bei euch anders ist, und lasst ihn an Tag 2 abnehmen. Der Simulator in diesem Ordner hält sich genau an diesen Vertrag.

## 1. Projekt

| | |
| --- | --- |
| **Team** | |
| **Projekt in einem Satz** | Ein Hangboard misst die Fingerkraft beim Hängen, führt durch Intervalltrainings und zeigt jeder Person ihren Fortschritt. |
| **Wer nutzt die Web-App, wofür?** | Kletternde: Training starten, eigene Entwicklung verfolgen, sich (freiwillig) vergleichen |
| **Projektadresse** | `https://…` |

## 2. Geräte

| Name im Dashboard | Hardware | Wo steht es? | Sichtbarkeit |
| --- | --- | --- | --- |
| Hangboard Kletterhalle | ESP32, HX711, S-Wägezelle 200 kg, Piezo-Summer, 2 LEDs | Kletterwand bzw. stabiler Haken über Matte | geteilt |

## 3. Messwerte (`readings`)

| `metric` | Einheit | Wertebereich | Messintervall | Sensor | Bemerkung |
| --- | --- | --- | --- | --- | --- |
| `kraft_kg` | kg | 0–150 | 200 ms, **nur während eines Hangs** | Wägezelle über HX711 (80 Hz, gemittelt) | 1 Nachkommastelle |

**Sendeintervall:** gesammelt alle 10 s. Befehle zusätzlich alle 2 s abholen, damit «Session starten» sofort wirkt.

## 4. Ereignisse (`events`)

| `type` | Wann wird es ausgelöst? (Regel) | Felder in `data` | Beispiel |
| --- | --- | --- | --- |
| `hang_start` | Kraft über 5 kg während 0,3 s | `person` | `{"person": "u_k3x9…"}` |
| `hang_ende` | Kraft unter 2 kg (Hysterese) | `dauer_s`, `spitze_kg`, `mittel_kg`, `abfall_prozent`, `person` | `{"dauer_s": 7.2, "spitze_kg": 48.3, "mittel_kg": 41.0, "abfall_prozent": 18, "person": "u_k3x9…"}` |
| `session_start` | Befehl `session_start` erhalten | `person` | `{"person": "u_k3x9…"}` |
| `session_ende` | Befehl `session_ende` | `person`, `haenge` | `{"person": "u_k3x9…", "haenge": 6}` |
| `training_ende` | Intervalltraining fertig | `person`, `wiederholungen`, `geschafft`, `haengen_s`, `pause_s` | `{"person": "u_k3x9…", "wiederholungen": 6, "geschafft": 5, "haengen_s": 7, "pause_s": 3}` |

`abfall_prozent`: Wie stark die Kraft vom Spitzenwert bis zur letzten Sekunde abfällt. Mass für Ermüdung.
`person`: die MMA-ID aus dem letzten `session_start`, sonst `null`.

## 5. Befehle (`commands`)

| `name` | `payload` | Was passiert auf dem Gerät? | Antwort (`result`) |
| --- | --- | --- | --- |
| `session_start` | – | Gerät merkt sich die Person, die den Befehl geschickt hat (`user_id` des Befehls) | «Session gestartet» |
| `session_ende` | – | Person vergessen, Ereignis `session_ende` | «Session beendet, 6 Hänge» |
| `training` | `{"haengen_s": 7, "pause_s": 3, "wiederholungen": 6}` | Summer piepst Start und Ende jedes Hangs, LED zeigt Hang/Pause | «Training gestartet: 6 × 7 s, Pause 3 s» |
| `tara` | – | Nullpunkt der Waage neu setzen (niemand hängt) | «Nullpunkt gesetzt» |

**Wie schnell muss ein Befehl ankommen?** ☐ beim nächsten Senden reicht ☒ schneller: Befehle alle 2 s abholen

## 6. Was die Web-App daraus macht

- Knopf «Ich hänge jetzt» startet eine Session für die angemeldete Person
- Persönlicher Verlauf: Spitzenkraft und Abfall pro Training, Bestleistung, Kraft im Verhältnis zum Körpergewicht (eigene Tabelle mit Angaben der Person)
- Trainingspläne zusammenstellen und ans Gerät schicken
- Rangliste nur für Personen, die mitmachen wollen (eigene Tabelle mit Einwilligung)

## 7. Personen und Datenschutz

| Frage | Antwort |
| --- | --- |
| Welche Daten beziehen sich auf Personen? | Kraftwerte und Trainings über `person` |
| Kamera oder Mikrofon im Spiel? Was verlässt das Gerät? | Nein |
| Wer sieht welche Daten? | Jede Person ihre eigenen; Rangliste nur mit Einwilligung |
| Wie lange speichern wir? | Bis Semesterende, danach löschen |
| Wie erfahren Betroffene davon? | Hinweis in der Web-App beim ersten Session-Start |

**Sicherheit:** Wägezelle und Aufhängung mit Reserve für mindestens das Dreifache des Körpergewichts. Eine Sicherungsschlinge parallel zur Wägezelle (locker). Füsse knapp über dem Boden, Matte darunter, keine dynamischen Züge.

## 8. Abnahme

| | Datum | Name |
| --- | --- | --- |
| Team ist sich einig | | |
| Lehrperson hat abgenommen | | |
