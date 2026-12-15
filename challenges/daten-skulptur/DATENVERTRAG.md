# Datenvertrag: Daten-Skulptur

Vorausgefüllt für diese Challenge. Passt an, was bei euch anders ist, und lasst ihn an Tag 2 abnehmen. Der Simulator in diesem Ordner hält sich genau an diesen Vertrag.

## 1. Projekt

| | |
| --- | --- |
| **Team** | |
| **Projekt in einem Satz** | Eine bewegliche Skulptur im Foyer zeigt, was die Klasse in der Web-App abstimmt, und misst, wie Menschen davor reagieren. |
| **Wer nutzt die Web-App, wofür?** | Alle Angemeldeten: abstimmen und die eigene Stimme in der Skulptur sehen; Team: auswerten, ob Bewegung Aufmerksamkeit erzeugt |
| **Projektadresse** | `https://…` |

## 2. Geräte

| Name im Dashboard | Hardware | Wo steht es? | Sichtbarkeit |
| --- | --- | --- | --- |
| Skulptur Foyer | ESP32, 8 Servos (SG90/MG90S) mit Stäben oder 8 LED-Säulen (WS2812), ToF-Sensor VL53L1X, 5-V-Netzteil 4 A | Foyer, Wand oder Sockel | geteilt |

## 3. Messwerte (`readings`)

| `metric` | Einheit | Wertebereich | Messintervall | Sensor | Bemerkung |
| --- | --- | --- | --- | --- | --- |
| `abstand_cm` | cm | 40–400 | 2 s | VL53L1X | Median aus 4 Messungen; 400 = niemand da |

**Sendeintervall:** gesammelt alle 10 s.

## 4. Ereignisse (`events`)

| `type` | Wann wird es ausgelöst? (Regel) | Felder in `data` | Beispiel |
| --- | --- | --- | --- |
| `annaeherung` | Abstand fällt unter 150 cm | `abstand_cm` | `{"abstand_cm": 132}` |
| `verweilt` | nach `annaeherung`: Abstand über 200 cm (Hysterese), nur wenn mindestens 3 s nah | `dauer_s`, `naechster_cm`, `bewegt` | `{"dauer_s": 18, "naechster_cm": 74, "bewegt": true}` |

`bewegt`: Hat sich die Skulptur in der letzten Minute bewegt oder läuft eine Animation?

## 5. Befehle (`commands`)

| `name` | `payload` | Was passiert auf dem Gerät? | Antwort (`result`) |
| --- | --- | --- | --- |
| `zeige` | `{"werte": [0.1, 0.3, 0.5, 0.7, 0.9, 1, 0.6, 0.2], "farbe": "#e75431"}` | 8 Stäbe bzw. Säulen fahren langsam auf die Höhen (0 = unten, 1 = oben) | «8 Werte angezeigt» |
| `animation` | `{"name": "welle"}` (`ruhe`, `welle`, `puls`) | Bewegungsmuster abspielen, bis `ruhe` | «Animation welle» |
| `helligkeit` | `{"prozent": 60}` | LED-Helligkeit | «Helligkeit 60 %» |

**Wie schnell muss ein Befehl ankommen?** ☐ beim nächsten Senden reicht ☒ schneller: Befehle alle 2 s abholen (sonst wirkt die Abstimmung träge)

## 6. Was die Web-App daraus macht

- Abstimmung mit 8 Kategorien (eigene Tabelle `votes`: `user_id`, Kategorie, Wert, Zeit). Eine Stimme pro Person und Tag.
- Ergebnis berechnen und als `zeige` senden; die Person sieht «Deine Stimme ist jetzt in der Skulptur»
- Auswertung: Bleiben Menschen länger, wenn sich die Skulptur bewegt? (`verweilt` mit `bewegt` true/false vergleichen)
- Live-Ansicht: Gerade schaut jemand hin

## 7. Personen und Datenschutz

| Frage | Antwort |
| --- | --- |
| Welche Daten beziehen sich auf Personen? | Stimmen der Angemeldeten |
| Kamera oder Mikrofon im Spiel? Was verlässt das Gerät? | Nein. Der ToF-Sensor misst nur einen Abstand und erkennt niemanden. |
| Wer sieht welche Daten? | Einzelstimmen nur die Person selbst; alle sehen das Ergebnis, erst ab 3 Stimmen |
| Wie lange speichern wir? | Stimmen bis Semesterende, Abstände 30 Tage |
| Wie erfahren Betroffene davon? | Schild an der Skulptur mit QR-Code zur Abstimmung |

## 8. Abnahme

| | Datum | Name |
| --- | --- | --- |
| Team ist sich einig | | |
| Lehrperson hat abgenommen | | |
