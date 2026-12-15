# MMA IoT Starter

Verbindet einen ESP32, Raspberry Pi oder Simulator mit eurer Web-App. MMA Auth übernimmt das Login. Eure PHP-API speichert Messwerte und Ereignisse in eurer eigenen Datenbank. Das Dashboard sendet Befehle zurück.

**[Eigene Kopie erstellen](https://github.com/MMACodeClub/mma-iot-starter/generate)** · [Web-App einrichten](docs/web.md) · [Lernrezepte](https://auth.mmacodeclub.ch/rezepte) · [Web-Vorlage ohne IoT](https://github.com/MMACodeClub/mma-auth-starter)

## Lokal ausprobieren

Startet aus eurem Projektordner mit PHP 8.4 oder 8.5 und öffnet [die Vorschau](http://127.0.0.1:8080).

```sh
php -S 127.0.0.1:8080 -t public dev/router.php
```

Lea besitzt ein Gerät, Sam sieht ein Teamgerät. Die Vorschau nutzt künstliche Daten und setzt sie beim Neuladen zurück. Geräte, echte Teamfreigaben und öffentliche Links testet ihr anschliessend auf eurer Projektadresse. Ladet den Ordner `dev/` nie hoch.

## Was drin ist

| Ordner / Datei | Für wen | Was |
| --- | --- | --- |
| `public/` | Web-Duo | Dashboard (`index.html`, `script.js`, `chart.js`, `style.css`) und alle API-Endpunkte unter `public/api/` |
| `app/` | Web-Duo | Helfer für Login, Datenbank, Geräteschlüssel. Liegt ausserhalb des Document-Root. |
| `schema.sql` | Web-Duo | Tabellen `users`, `device_members`, `devices`, `ingest_batches`, `readings`, `events`, `commands` |
| `firmware/esp32/mma_geraet/` | Hardware-Duo | Arduino-Sketch: WLAN, Puffer, Senden, Befehle. Ihr füllt nur Sensoren, Ereignisse und Befehle aus. |
| `devices/node/` | Hardware-Duo, Web-Duo | Geräte-Client für Node.js und ein **Simulator**, der ohne Hardware Daten liefert |
| `devices/python/` | Hardware-Duo | Geräte-Client für Python, z.B. für Kamera und KI auf dem Raspberry Pi |
| [`challenges/`](challenges/) | alle vier | **Challenge-Katalog:** sechs Projekte mit vorausgefülltem Datenvertrag und passendem Simulator |
| [`DATENVERTRAG.md`](DATENVERTRAG.md) | alle vier | Was fliesst zwischen Gerät und Web-App? Füllt ihr an Tag 2 gemeinsam aus. |
| [`docs/`](docs/) | alle | Anleitungen und API-Referenz |

## Tag 1: so startet ihr

### Alle zusammen (10 min)

1. Challenge aus dem [Katalog](challenges/README.md) wählen oder den Joker ziehen.
2. Eine Person erstellt die Kopie mit **Use this template** und lädt das Team auf GitHub ein.
3. Alle erstellen ein [MMA-Konto](https://auth.mmacodeclub.ch/registrieren), falls noch nicht vorhanden.

### Web-Duo: Backend auf Hostpoint (ca. 45 min)

Anleitung: [docs/web.md](docs/web.md)

1. Datenbank anlegen und `schema.sql` in phpMyAdmin importieren.
2. `config.example.php` nach `config.php` kopieren und ausfüllen.
3. `app/`, `public/` und `config.php` per SFTP hochladen, Document-Root auf `public/` setzen.
4. Domain im [Konto](https://auth.mmacodeclub.ch/konto#domains) eintragen. Projektadresse öffnen, Checkliste prüfen, anmelden, **Gerät koppeln**. Nur das Hardware-Duo bekommt den Schlüssel. Nach dem Test `setup` in config.php auf `false` setzen und erneut hochladen.

### Team und Demo-Day

Alle melden sich einmal in der Web-App an. Unter **Teammitglied hinzufügen** trägt die Person, der das Gerät gehört, die angezeigte MMA-ID des jeweiligen Teammitglieds ein. Diese Person kann Messwerte und Ereignisse sehen und Befehle senden. Die Mitgliedschaft lässt sich am Gerät wieder entfernen.

Die öffentliche Demo ist zunächst aus. Schaltet sie nur für unkritische Daten ein. Jede Person mit dem Link sieht den Gerätenamen und alle Messgrössen der letzten Stunde. Ereignisse, Befehle und Kontodaten bleiben privat. Prüft den Link in einem privaten Fenster und deaktiviert die Demo nach der Präsentation.

### Hardware-Duo: erst simulieren, dann flashen

Anleitung: [docs/geraet-esp32.md](docs/geraet-esp32.md) · [docs/geraet-pi.md](docs/geraet-pi.md)

1. Den Simulator eurer Challenge mit dem Schlüssel starten, z.B. `node challenges/kicker-liga/simulator.mjs --verlauf 5`. Im Dashboard erscheinen sofort mehrere Tage Daten.
2. Arduino IDE einrichten, `secrets.h` ausfüllen, ESP32 flashen. Die BOOT-Taste löst schon ein Ereignis aus.

### Ziel am Abend

Beide Hälften laufen, das Dashboard zeigt echte Daten.

## Ohne Hardware weiterarbeiten

Der Simulator ist fürs Web-Duo genauso wichtig wie fürs Hardware-Duo: Koppelt in der Web-App ein Gerät «Simulator», startet `devices/node/simulator.mjs` auf eurem Laptop und baut die Web-App mit diesen Daten. Sobald der Datenvertrag steht, passt ihr den Simulator an eure echten Messgrössen an. So wartet niemand auf niemanden.

## Regeln, die euch Ärger ersparen

- **Geräte reden nur mit der API**, nie direkt mit der Datenbank. Datenbank-Zugangsdaten gehören nicht auf ein Gerät.
- **Die user_id kommt immer aus dem geprüften Login**, nie aus dem, was der Browser schickt.
- **`config.php`, `secrets.h` und `device.config.json` gehören nicht ins Repo.** Sie stehen in `.gitignore`. Landet ein Geräteschlüssel trotzdem auf GitHub: im Dashboard «Neuer Schlüssel».
- **Bedeutung statt Rohdaten.** Ein Gerät, das 80-mal pro Sekunde misst, wertet selbst aus und schickt «Hang beendet, Spitze 52 kg», nicht 80 Werte pro Sekunde.
- **Namen** für Messgrössen, Ereignisse und Befehle: klein, a–z, 0–9 und `_`, z.B. `co2`, `kraft_kg`, `tuer_offen`.

## Anleitungen

| Datei | Inhalt |
| --- | --- |
| [challenges/README.md](challenges/README.md) | Challenge-Katalog: sechs Projekte, Raster, Kits, Fahrplan |
| [docs/api.md](docs/api.md) | Alle Endpunkte mit Beispielen: was ein Gerät sendet, was die Web-App abfragt |
| [docs/web.md](docs/web.md) | Hostpoint einrichten, Dashboard erweitern, eigene Endpunkte, Zeitreihen in SQL |
| [docs/geraet-esp32.md](docs/geraet-esp32.md) | Arduino IDE, Flashen, eigene Sensoren, WLAN, HTTPS-Zertifikat |
| [docs/geraet-pi.md](docs/geraet-pi.md) | Node- und Python-Client, Kamera und KI, Autostart für den Feldtest |
| [docs/datenschutz.md](docs/datenschutz.md) | Checkliste nach nDSG, besonders für Kamera und Mikrofon |

## Wenn etwas nicht klappt

| Problem | Prüfen |
| --- | --- |
| Gerät: `401 Unbekannter Geräteschlüssel` | Schlüssel vollständig kopiert? Wurde er im Dashboard erneuert oder das Gerät gelöscht? |
| Gerät: `400 readings[3].metric …` | Die Meldung nennt den fehlerhaften Eintrag. Namen klein und ohne Leerzeichen. |
| Gerät: keine Verbindung | Stimmt die Adresse in `secrets.h` bzw. `device.config.json` (mit `/api/`)? Ist das WLAN 2,4 GHz und ohne Login-Seite? |
| Dashboard: Gerät «noch nie verbunden» | Läuft das Gerät? Seriellen Monitor bzw. Terminal ansehen. |
| Web: API liefert 401 | Abmelden und neu anmelden. Ist `public/api/.htaccess` hochgeladen? |
| Web: API liefert 403 | Hast du die nötigen Rechte? Domain freigeschaltet? Stimmt `app_origin` in `config.php` exakt? |
| Web: 500 «Datenbankabfrage fehlgeschlagen» | Ist `schema.sql` importiert? Stimmen Tabellen- und Spaltennamen in eurer SQL-Abfrage? |
| Web: «Das Backend liefert kein JSON» | Läuft die Seite lokal? PHP und Datenbank laufen bei Hostpoint. Testet auf der HTTPS-Projektadresse. |

Basiert auf dem [MMA Auth Starter](https://github.com/MMACodeClub/mma-auth-starter). [MIT-Lizenz](LICENSE)

Automatischer Gerätetest mit Node.js 22+, PHP, OpenSSL und Docker im Projektordner über `node --test test/integration.test.mjs`. Er nutzt eine eigene temporäre Datenbank.
