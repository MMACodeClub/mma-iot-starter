# Challenge-Katalog

Sechs Projekte, die mehr können als «ein Lämpchen leuchtet und man hält eine RFID-Karte hin». Jedes Team wählt an Tag 1 eine Challenge oder bringt mit dem **Joker** eine eigene Idee.

Jede Challenge hat einen eigenen Ordner mit

- einem **vorausgefüllten Datenvertrag**: Namen, Einheiten, Regeln für Ereignisse, Befehle. Ihr passt ihn an Tag 2 an, statt bei null zu beginnen.
- einem **Simulator**, der genau diese Daten liefert, auf Wunsch mit mehreren Tagen Vergangenheit. Das Web-Duo baut ab Tag 1 mit realistischen Daten, während das Hardware-Duo lötet.

## Was jede Challenge erfüllen muss

| | Kriterium | Heisst konkret |
| --- | --- | --- |
| ① | **Bedeutung auf dem Gerät** | Das Gerät erkennt Ereignisse (Schwellen mit Hysterese, Spitzenwerte, Klassifikation), statt nur Rohwerte durchzureichen |
| ② | **Rückkanal** | Die Web-App verändert, was das Gerät tut |
| ③ | **Zeitreihen auswerten** | Trends, Vergleiche, Tagesprofile, Prognosen, nicht nur «aktueller Wert» |
| ④ | **Echte Personalisierung** | Daten und Ansichten gehören Personen; Teilen nur mit Einwilligung |
| ⑤ | **Robustheit** | Offline-Puffer, Wiederholen ohne Duplikate, Feldtest über 48 h |
| ⑥ | **Datenschutzkonzept** | Datenminimierung, Transparenz, Löschfristen (nDSG) |

**Mindestens 3 davon.** ⑥ ist Pflicht, sobald eine Kamera, ein Mikrofon oder Standortdaten im Spiel sind. Jede Challenge unten ist so gebaut, dass 4 bis 6 Kriterien drin liegen. ⑤ bringt die Vorlage schon weitgehend mit, der Feldtest gehört trotzdem dazu.

## Übersicht

| Challenge | Gerät | Die Web-App … | Hardware | Web | Kriterien |
| --- | --- | --- | --- | --- | --- |
| [Hangboard-Trainer](#1-hangboard-trainer) | ESP32 + Wägezelle | führt durchs Fingerkraft-Training und zeigt den Fortschritt pro Person | ●●○ | ●●○ | ① ② ③ ④ ⑥ |
| [Lernraum-Radar](#2-lernraum-radar) | ESP32-S3 + Mikrofon + CO₂ | empfiehlt den Raum, in dem man jetzt am besten lernt | ●●○ | ●●● | ① ② ③ ④ ⑥ |
| [Platz-Zähler](#3-platz-zähler) | Raspberry Pi + Kamera + KI | sagt voraus, wann der Velostand voll ist | ●●● | ●●● | ① ② ③ ④ ⑥ |
| [Daten-Skulptur](#4-daten-skulptur) | ESP32 + Servos + Abstandssensor | lässt die Klasse abstimmen; die Skulptur macht es sichtbar | ●●● | ●●○ | ① ② ③ ④ ⑥ |
| [Kicker-Liga](#5-kicker-liga) | ESP32 + Lichtschranken | führt eine Liga mit Elo-Rangliste und Live-Spielstand | ●●○ | ●●● | ① ② ③ ④ ⑥ |
| [Spur-Logger](#6-spur-logger) | ESP32 + GNSS (oder Pi Zero) | zeigt Touren auf der Karte, auch nach Stunden ohne Netz | ●●● | ●●○ | ① ② ③ ④ ⑤ ⑥ |

●○○ machbar · ●●○ fordernd · ●●● anspruchsvoll. Eine Challenge darf von zwei Teams gewählt werden; am Demo-Day vergleichen sie dann ihre Lösungen.

---

## 1. Hangboard-Trainer

> Ein Hangboard misst, wie stark du dich hältst, piepst dich durchs Intervalltraining und zeigt dir, ob du stärker wirst.

**Szenario.** Kletternde trainieren Fingerkraft, indem sie an einer Griffleiste hängen. Ob das Training wirkt, sieht man von Auge nicht. Eine Wägezelle zwischen Aufhängung und Hangboard misst die Kraft. Das Gerät erkennt jeden Hang, berechnet Spitzenkraft und Ermüdung und weiss dank der Web-App, wer gerade hängt: Die Person tippt «Ich hänge jetzt», ganz ohne RFID.

### Gerät (Hardware-Duo)

- Wägezelle über HX711 auslesen, kalibrieren, tarieren
- Hang erkennen: Start ab 5 kg, Ende unter 2 kg (Hysterese); Spitze, Mittel und Kraftabfall berechnen
- Während eines Hangs die Kraft alle 200 ms senden, sonst nichts
- Intervalltraining aus der Web-App abspielen: Summer piepst Start und Ende, LEDs zeigen Hang und Pause
- Die Person aus `session_start` merken (`user_id` des Befehls) und jedem Hang mitgeben

### Web-App (Web-Duo)

- «Ich hänge jetzt»-Knopf, Session-Ansicht mit Live-Kraftkurve
- Persönlicher Verlauf: Spitzenkraft und Ermüdung pro Training, Bestleistung, Kraft im Verhältnis zum Körpergewicht
- Trainingspläne zusammenstellen und ans Gerät schicken
- Rangliste nur für Personen, die mitmachen wollen

**Kit:** ESP32, HX711-Modul, S-Wägezelle 200 kg mit Ösen, Griffleiste aus Holz, 2 Bandschlingen, 2 Schraubkarabiner, Piezo-Summer, 2 LEDs, Kalibriergewicht (z.B. 10-kg-Hantelscheibe).
Bibliothek: «HX711 Arduino Library» (Bogdan Necula).

| Bis | Ziel |
| --- | --- |
| Tag 3 (M1) | Kraft kommt kalibriert im Dashboard an; `hang_ende` mit Spitze und Dauer |
| Tag 6 | Sessions pro Person, Intervalltraining per Befehl, persönlicher Verlauf |
| Stretch | Rechte und linke Hand getrennt (zwei Wägezellen), Trainingsempfehlung aus dem Verlauf |

### Achtung

- **Sicherheit zuerst:** Aufhängung und Wägezelle mit Reserve für mindestens das Dreifache des Körpergewichts, Sicherungsschlinge parallel, Füsse knapp über dem Boden, Matte. Keine dynamischen Züge.
- Viele HX711-Module messen ab Werk nur 10-mal pro Sekunde. Für 80 Hz muss der RATE-Pin auf HIGH (Lötbrücke).

Ordner: [hangboard-trainer/](hangboard-trainer/) · [Datenvertrag](hangboard-trainer/DATENVERTRAG.md) · [Simulator](hangboard-trainer/simulator.mjs)

---

## 2. Lernraum-Radar

> Sensoren in mehreren Räumen hören zu, ohne mitzuhören, und sagen dir, wo du jetzt am besten lernen kannst.

**Szenario.** Wer lernen will, sucht einen ruhigen Raum mit guter Luft. Pro Raum misst ein Gerät Lautstärke, CO₂, Temperatur und Feuchte. Das Mikrofon liefert nur einen Pegel, nie Ton. Die Web-App kennt die Vorlieben jeder Person («höchstens 50 dB, CO₂ unter 1000 ppm») und empfiehlt den passenden Raum, heute und für die nächste Stunde.

### Gerät (Hardware-Duo)

- I²S-Mikrofon auslesen und den Pegel über 2 s mitteln (RMS → dB); Audio verlässt den Speicher nie
- SCD41 alle 10 s auslesen
- Ereignisse: `laut`/`wieder_ruhig` und `co2_hoch`/`co2_ok`, jeweils mit Hysterese
- LED-Ring als Ampel, pulsiert während einer Fokuszeit; Schwellen per Befehl änderbar
- **Zwei Geräte bauen**, sonst gibt es nichts zu vergleichen

### Web-App (Web-Duo)

- «Wo lerne ich jetzt?»: Räume sortiert nach den persönlichen Vorlieben (eigene Tabelle pro Person)
- Prognose aus dem Tagesprofil: gleicher Wochentag, gleiche Uhrzeit, letzte Wochen
- Fokuszeit starten, danach auswerten: Wie ruhig war es wirklich?
- Ampel automatisch steuern, z.B. rot bei `co2_hoch`

**Kit (pro Raum):** ESP32-S3, I²S-Mikrofon INMP441, CO₂-Sensor SCD41 (oder SCD40), LED-Ring WS2812 mit 12 LEDs, USB-Netzteil.
Bibliotheken: «Sensirion I2C SCD4x», «Adafruit NeoPixel»; I²S über das ESP32-Boardpaket.

| Bis | Ziel |
| --- | --- |
| Tag 3 (M1) | Ein Raum: Pegel und CO₂ im Dashboard, `co2_hoch` funktioniert |
| Tag 6 | Zwei Räume, Empfehlung nach Vorlieben, Fokuszeit, Ampel |
| Stretch | Geräuschklassen auf dem Gerät (Gespräch, Musik, Baulärm) mit TinyML, z.B. Edge Impulse |

### Achtung

- Der Pegel ist nicht kalibriert, also relativ. Grob abgleichen mit einer Schallpegel-App auf dem Handy.
- Der SCD41 braucht nach dem Einschalten einige Minuten, bis die Werte stabil sind.
- Datenschutz: Schild am Gerät «Hier wird Lautstärke gemessen, kein Ton aufgezeichnet».

Ordner: [lernraum-radar/](lernraum-radar/) · [Datenvertrag](lernraum-radar/DATENVERTRAG.md) · [Simulator](lernraum-radar/simulator.mjs)

---

## 3. Platz-Zähler

> Eine Kamera mit KI zählt freie Velo-Plätze. Bilder verlassen das Gerät nie. Die Web-App sagt dir, ob du um 8:15 noch einen Platz findest.

**Szenario.** Morgens ist der Velostand voll, mittags halb leer. Ein Raspberry Pi mit Kamera erkennt Velos im Bild, zählt sie und schickt nur Zahlen. Aus dem Verlauf mehrerer Tage lernt die Web-App das Muster und warnt Pendelnde, bevor es voll wird. Statt Velostand geht auch: Mensa-Schlange, Parkplatz, Gestell mit Leihgeräten.

### Gerät (Hardware-Duo)

- Kamerabild alle 10 s mit einem vortrainierten Objekterkennungsmodell auswerten, nur die Klasse «Velo» in der Zählzone
- Glätten: Median der letzten 3 Zählungen, damit verdeckte Velos die Zahl nicht flackern lassen
- Ereignisse `ankunft`, `abfahrt`, `voll`, `wieder_frei`, nur wenn das Modell sicher genug ist
- Kapazität, Zählzone und Sicherheitsschwelle per Befehl einstellbar
- Läuft mit Autostart über Tage (systemd), siehe [docs/geraet-pi.md](../docs/geraet-pi.md)

### Web-App (Web-Duo)

- Live-Belegung mit Trend
- Prognose «Wie voll ist es um 8:15?» aus gleichen Wochentagen
- Persönlicher Alarm: «Ich komme um 7:50, warn mich, wenn es eng wird»
- Kalibrierseite für den Hausdienst: Kapazität und Zone setzen

**Kit:** Raspberry Pi 5 (4 GB), Camera Module 3, Netzteil 27 W, Gehäuse, SD-Karte 32 GB (vorbereitet). Optional AI HAT+ für schnellere Erkennung.
Software: `picamera2`, Ultralytics YOLO in der kleinsten Variante, Python-Client aus `devices/python`.

| Bis | Ziel |
| --- | --- |
| Tag 3 (M1) | Pi zählt Velos auf einem Testbild bzw. live, `belegt` im Dashboard |
| Tag 6 | Glättung, Ereignisse, Zone per Befehl, Prognose aus Simulator-Verlauf |
| Stretch | Prognose mit echten Daten aus dem Feldtest vergleichen; Belegung pro Reihe |

### Achtung

- Datenschutz ist hier der Kern: Kamera nur auf den Velostand richten, keine Bilder speichern oder senden, Schild aufstellen, Standort mit dem Hausdienst klären.
- Das Modell braucht auf dem Pi 5 ohne Beschleuniger etwa eine Sekunde pro Bild. Alle 10 s zählen reicht.
- Gegenlicht, Nacht und Spiegelungen hinter Glas senken die Konfidenz. Deshalb wird sie mitgesendet.

Ordner: [platz-zaehler/](platz-zaehler/) · [Datenvertrag](platz-zaehler/DATENVERTRAG.md) · [Simulator](platz-zaehler/simulator.mjs)

---

## 4. Daten-Skulptur

> Die Klasse stimmt in der Web-App ab, acht Stäbe im Foyer fahren auf die Ergebnisse. Und die Skulptur merkt, wer stehen bleibt.

**Szenario.** Eine Skulptur macht Daten sichtbar, die sonst in einer Tabelle verschwinden: Stimmung der Woche, Lieblingsmensa-Menü, Auslastung der Räume. Acht Servos (oder LED-Säulen) zeigen acht Werte. Ein Abstandssensor misst, ob Menschen näherkommen und wie lange sie bleiben. So kann das Team prüfen, ob Bewegung Aufmerksamkeit erzeugt.

### Gerät (Hardware-Duo)

- 8 Servos über einen PCA9685-Treiber; Bewegungen sanft rampen statt springen
- Abstand mit VL53L1X messen, Median gegen Ausreisser
- Ereignisse `annaeherung` und `verweilt` mit Hysterese (nah unter 150 cm, weg erst über 200 cm)
- Befehle `zeige`, `animation`, `helligkeit`; Befehle alle 2 s abholen, damit die Abstimmung sofort sichtbar wird

### Web-App (Web-Duo)

- Abstimmung mit 8 Kategorien, eine Stimme pro Person und Tag (eigene Tabelle `votes`)
- Ergebnis berechnen und senden; die Person sieht «Deine Stimme ist jetzt in der Skulptur»
- Auswertung: Bleiben Menschen länger, wenn sich die Skulptur bewegt?
- Live-Ansicht: Gerade schaut jemand hin

**Kit:** ESP32, 8 Servos MG90S, Servotreiber PCA9685, ToF-Sensor VL53L1X, Netzteil 5 V/4 A, Rundstäbe, Sperrholz bzw. Karton. Alternative: WS2812-Streifen als 8 Säulen.
Bibliotheken: «Adafruit PWM Servo Driver», «SparkFun VL53L1X», «Adafruit NeoPixel».

| Bis | Ziel |
| --- | --- |
| Tag 3 (M1) | Befehl `zeige` bewegt die Servos, `annaeherung` kommt an |
| Tag 6 | Abstimmung → Skulptur, `verweilt` mit `bewegt`, Animationen |
| Stretch | Skulptur reagiert selbst auf Annäherung (Begrüssungs-Animation), A/B-Vergleich in der Web-App |

### Achtung

- Servos **nie über USB** versorgen: eigenes Netzteil, gemeinsame Masse mit dem ESP32, Kondensator am Netzteil.
- Mechanik frisst Zeit. Früh einen Prototyp aus Karton bauen.

Ordner: [daten-skulptur/](daten-skulptur/) · [Datenvertrag](daten-skulptur/DATENVERTRAG.md) · [Simulator](daten-skulptur/simulator.mjs)

---

## 5. Kicker-Liga

> Der Tischkicker zählt die Tore selbst, misst den härtesten Schuss und führt eine Liga mit Elo-Rangliste.

**Szenario.** Am Kicker wird gestritten: Wer hat gewonnen, wie stand es, wer ist eigentlich der Beste? Zwei Lichtschranken pro Tor erkennen jedes Tor und messen aus der Zeit zwischen ihnen die Schussgeschwindigkeit. Die Web-App ist die Lobby: Teams bilden, Spiel starten, live mitverfolgen, danach rechnet sie die Rangliste neu.

### Gerät (Hardware-Duo)

- Lichtschranken mit Interrupts und `micros()` auswerten; Geschwindigkeit = 5 cm / Zeitdifferenz
- Prellen und Abpraller abfangen: 1 s Sperre nach einem Tor
- Stand führen, Spielende bei `bis` Toren erkennen, Tor-Animation auf dem LED-Streifen
- Befehle `spiel_start`, `spiel_abbruch`, `korrektur`; Befehle alle 1–2 s abholen

### Web-App (Web-Duo)

- Lobby: wer spielt rot, wer blau (eigene Tabelle `spiele`), Spiel starten
- Live-Spielstand auf dem Handy
- Elo-Rangliste pro Person, härtester Schuss, mit wem man am häufigsten gewinnt
- Korrektur-Knopf für Fehlzählungen

**Kit:** ESP32, 4 IR-Lichtschranken (Sender und Empfänger, 3–5 mm), WS2812-Streifen, Piezo-Summer, Kabel, Klettband. **Ein Tischkicker**, der umgebaut werden darf, oder ein selbstgebautes Mini-Tor mit Tischtennisball.
Bibliothek: «Adafruit NeoPixel»; Interrupts mit `attachInterrupt`.

| Bis | Ziel |
| --- | --- |
| Tag 3 (M1) | Ein Tor wird erkannt und mit Geschwindigkeit gemeldet |
| Tag 6 | Spiele aus der Lobby, Live-Stand, Rangliste |
| Stretch | Tor-Replay als Zeitlupe der Geschwindigkeit, Turniermodus |

### Achtung

- Zugang zu einem Kicker vorher klären.
- Sonnenlicht stört IR-Lichtschranken: Torkanal abdecken.
- Kabel so führen, dass sie nicht in die Stangen geraten.

Ordner: [kicker-liga/](kicker-liga/) · [Datenvertrag](kicker-liga/DATENVERTRAG.md) · [Simulator](kicker-liga/simulator.mjs)

---

## 6. Spur-Logger

> Fährt mit aufs Velo, auf die Piste oder in die Berge, sammelt auch ohne Netz und liefert alles nach, sobald es wieder Empfang hat.

**Szenario.** Unterwegs gibt es Funklöcher. Ein Logger zeichnet Position, Höhe und Tempo auf, erkennt Pausen, Sprünge und Stürze und puffert alles. Kommt er in ein WLAN oder an einen Handy-Hotspot, liefert er nach, mit den richtigen Zeitstempeln und ohne Duplikate. Die Web-App zeigt die Touren auf der Karte. Das ist die Challenge für Teams, die Robustheit ernst nehmen wollen.

### Gerät (Hardware-Duo)

- GNSS über UART lesen, Barometer für die Höhe (beim Start auf GNSS-Höhe setzen), Beschleunigungssensor für Sprünge und Stürze
- Auf dem Gerät rechnen: Distanz nur bei Bewegung, Höhenmeter mit 3 m Hysterese, Pausen ab 30 s
- **Offline-Puffer für eine ganze Tour:** In der ESP32-Vorlage `MAX_READINGS` erhöhen (z.B. 2000) oder in LittleFS schreiben
- Befehle `tour_start`, `tour_ende`, `modus`, `intervall`

### Web-App (Web-Duo)

- Touren-Liste, Karte mit Leaflet und OpenStreetMap, Höhenprofil, Tempo-Verlauf
- Pausen, Sprünge und Stürze als Markierungen
- Wochenstatistik und persönliche Rekorde
- Einzelne Tour teilen, dabei Start und Ziel ausblenden

**Kit A:** ESP32-Board mit LiPo-Anschluss, GNSS-Modul NEO-M8N mit Antenne, BMP280, MPU-6050, LiPo-Akku, Gehäuse.
Bibliotheken: «TinyGPSPlus», «Adafruit BMP280», «Adafruit MPU6050»; LittleFS im Boardpaket.
**Kit B:** Raspberry Pi Zero 2 W, USB-GNSS-Empfänger, Powerbank, Python-Client mit grossem Puffer (`max_buffer=100000`).

| Bis | Ziel |
| --- | --- |
| Tag 3 (M1) | Position und Tempo vom Balkon bzw. Pausenplatz im Dashboard |
| Tag 6 | Echte Tour mit Funkloch, Nachlieferung, Karte und Höhenprofil, `tour_ende` mit Zusammenfassung |
| Stretch | Puffer übersteht einen Neustart (LittleFS bzw. Datei), Privacy-Zonen in der Web-App |

### Achtung

- Standortdaten verraten Wohnort und Gewohnheiten: Gerät privat, Teilen nur bewusst und ohne Start/Ziel.
- GNSS braucht freien Himmel. Drinnen gibt es keinen Fix, testet am Fenster oder draussen.
- Auf dem ESP32 ist ein Messwert ein `float`: Für Koordinaten reicht das auf etwa einen halben Meter.

Ordner: [spur-logger/](spur-logger/) · [Datenvertrag](spur-logger/DATENVERTRAG.md) · [Simulator](spur-logger/simulator.mjs)

---

## Joker: eure eigene Idee

Ihr habt eine bessere Idee? Gut. Bedingungen:

- **Pitch bis Ende Tag 1:** 3 Minuten, wer nutzt es, was misst das Gerät, was macht die Web-App daraus.
- Erfüllt mindestens 3 Kriterien aus dem Raster, ⑥ bei Kamera, Mikrofon oder Standort.
- Hardware ist da oder bis Tag 2 beschaffbar. Keine Netzspannung, nichts, was Menschen gefährdet.
- Ihr füllt den leeren [Datenvertrag](../DATENVERTRAG.md) aus und passt einen Simulator an (der aus `devices/node` ist der einfachste Start).

---

## Simulatoren starten

```bash
cd challenges/hangboard-trainer                      # euer Ordner
cp ../../devices/node/device.config.example.json device.config.json
#   apiUrl und deviceKey eintragen (Gerät in der Web-App koppeln)
node simulator.mjs --verlauf 5                       # 5 Tage Vergangenheit, dann live
```

- `--verlauf 1` bis `6` erzeugt so viele Tage Vergangenheit, gleichmässig wie ein echtes Gerät. Nur einmal pro Gerät verwenden, sonst gibt es den Verlauf doppelt.
- Ohne `--verlauf` läuft der Simulator nur live.
- Befehle aus der Web-App führt der Simulator aus, genau wie im Datenvertrag beschrieben. Während der Verlauf erzeugt wird, warten sie und kommen danach dran.
- Verlauf-Daten verwenden erfundene Personen wie `u_demo_lea`. Rechnet in der Web-App damit, dass es zu einer `person` keinen Eintrag in `users` gibt.

Sobald das echte Gerät läuft, koppelt ihr es als eigenes Gerät. Den Simulator lasst ihr für Tests weiterlaufen.
