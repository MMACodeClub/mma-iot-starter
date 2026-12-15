# Datenvertrag: Kicker-Liga

Vorausgefüllt für diese Challenge. Passt an, was bei euch anders ist, und lasst ihn an Tag 2 abnehmen. Der Simulator in diesem Ordner hält sich genau an diesen Vertrag.

## 1. Projekt

| | |
| --- | --- |
| **Team** | |
| **Projekt in einem Satz** | Ein Tischkicker erkennt Tore und misst die Schussgeschwindigkeit; die Web-App führt eine Liga mit Elo-Rangliste. |
| **Wer nutzt die Web-App, wofür?** | Spielende: Spiel anmelden, live mitverfolgen, eigene Statistik und Rangliste |
| **Projektadresse** | `https://…` |

## 2. Geräte

| Name im Dashboard | Hardware | Wo steht es? | Sichtbarkeit |
| --- | --- | --- | --- |
| Kicker Mensa | ESP32, 4 IR-Lichtschranken (2 pro Tor, 5 cm Abstand), LED-Streifen WS2812, Piezo-Summer | im Torkanal des Kickers | geteilt |

## 3. Messwerte (`readings`)

| `metric` | Einheit | Wertebereich | Messintervall | Sensor | Bemerkung |
| --- | --- | --- | --- | --- | --- |
| `torschuss_kmh` | km/h | 2–80 | bei jedem Tor | 2 Lichtschranken | 0,05 m / Zeit zwischen den Schranken, 1 Nachkommastelle |

**Sendeintervall:** gesammelt alle 10 s. Befehle alle 1–2 s abholen.

## 4. Ereignisse (`events`)

| `type` | Wann wird es ausgelöst? (Regel) | Felder in `data` | Beispiel |
| --- | --- | --- | --- |
| `spiel_start` | Befehl `spiel_start` | `spiel_id`, `bis` | `{"spiel_id": "s42", "bis": 10}` |
| `tor` | Schranke 1, dann Schranke 2 innerhalb 50 ms; danach 1 s Sperre (Ball prallt zurück) | `spiel_id`, `seite`, `kmh`, `stand` | `{"spiel_id": "s42", "seite": "rot", "kmh": 31.4, "stand": {"rot": 4, "blau": 2}}` |
| `korrektur` | Befehl `korrektur` | `spiel_id`, `seite`, `tore`, `stand` | `{"spiel_id": "s42", "seite": "blau", "tore": -1, "stand": {"rot": 4, "blau": 1}}` |
| `spiel_ende` | eine Seite erreicht `bis` | `spiel_id`, `sieger`, `stand`, `dauer_s` | `{"spiel_id": "s42", "sieger": "rot", "stand": {"rot": 10, "blau": 7}, "dauer_s": 512}` |
| `spiel_abbruch` | Befehl `spiel_abbruch` | `spiel_id`, `stand` | `{"spiel_id": "s42", "stand": {"rot": 3, "blau": 3}}` |

`seite`: `rot` oder `blau`, die Seite, die das Tor **erzielt** hat.

## 5. Befehle (`commands`)

| `name` | `payload` | Was passiert auf dem Gerät? | Antwort (`result`) |
| --- | --- | --- | --- |
| `spiel_start` | `{"spiel_id": "s42", "bis": 10}` | Stand auf 0:0, LED-Lauflicht, Tore zählen | «Spiel s42 läuft bis 10» |
| `spiel_abbruch` | – | Spiel beenden ohne Sieger | «Spiel s42 abgebrochen bei 3:3» |
| `korrektur` | `{"seite": "blau", "tore": -1}` | Fehlerkennung korrigieren | «Stand jetzt 4:1» |

**Wie schnell muss ein Befehl ankommen?** ☐ beim nächsten Senden reicht ☒ schneller: Befehle alle 1–2 s abholen

## 6. Was die Web-App daraus macht

- Lobby: Wer spielt rot, wer blau (eigene Tabelle `spiele`: `spiel_id`, Spielende pro Seite, Zeit), dann `spiel_start` senden
- Live-Spielstand auf dem Handy, Tor-Animation
- Elo-Rangliste pro Person, härtester Schuss, Siegquote mit wem zusammen
- Korrektur-Knopf für Fehlzählungen

## 7. Personen und Datenschutz

| Frage | Antwort |
| --- | --- |
| Welche Daten beziehen sich auf Personen? | Spiele und Ergebnisse der Angemeldeten |
| Kamera oder Mikrofon im Spiel? Was verlässt das Gerät? | Nein |
| Wer sieht welche Daten? | Rangliste alle, die mitspielen; Teilnahme freiwillig |
| Wie lange speichern wir? | Bis Semesterende |
| Wie erfahren Betroffene davon? | Hinweis in der Lobby; Spielname statt echtem Namen möglich |

## 8. Abnahme

| | Datum | Name |
| --- | --- | --- |
| Team ist sich einig | | |
| Lehrperson hat abgenommen | | |
