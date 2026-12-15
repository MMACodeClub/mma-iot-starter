# Web-Duo: Backend einrichten und Web-App bauen

Ihr betreibt den Server: die API, die Daten der Geräte annimmt, und die Web-App, die damit arbeitet. Alles läuft mit PHP und MariaDB bei Hostpoint, wie im MMA Auth Starter.

## 1. Hostpoint einrichten

Ihr braucht eine Projektadresse mit HTTPS, einen SFTP-Zugang und eine Datenbank. Die Angaben erhaltet ihr von eurer Lehrperson oder im Hostpoint Control Panel.

1. **Datenbank:** Im Control Panel unter **Datenbanken** eine Datenbank anlegen, in **phpMyAdmin** öffnen und über **Importieren** die Datei `schema.sql` einlesen. Es entstehen sieben Tabellen: `users`, `device_members`, `devices`, `readings`, `events`, `commands`, `ingest_batches`.
2. **Konfiguration:** `config.example.php` nach `config.php` kopieren und ausfüllen:

   | Einstellung | Wert |
   | --- | --- |
   | `app_origin` | eure HTTPS-Adresse ohne `/` am Ende, z.B. `https://raumklima.example.ch` |
   | `db_host`, `db_name`, `db_user`, `db_password` | aus dem Control Panel |

3. **Website:** Unter **Websites** die Projektadresse mit PHP 8.4 oder 8.5 mit cURL, PDO MySQL und mbstring und HTTPS einrichten. **Document-Root** auf `www/euer-projekt/public` setzen.
4. **Hochladen:** Per SFTP (Port 22) `app/`, `public/` und `config.php` nach `www/euer-projekt/` laden. Auch die versteckten Dateien `public/.htaccess` und `public/api/.htaccess` mitnehmen.
5. **Domain freischalten:** Im [MMA-Konto unter Domains](https://auth.mmacodeclub.ch/konto#domains) eure Projektadresse eintragen (für `*.mmacodeclub.ch` nicht nötig).
6. **Testen:** Adresse öffnen, Installationscheck durchgehen, anmelden, ein Gerät «Simulator» koppeln. Den Schlüssel gebt ihr dem Hardware-Duo oder startet den Simulator selbst (siehe unten).

```text
www/euer-projekt/
├── app/            ← Helfer, nicht öffentlich
├── config.php      ← Zugangsdaten, nicht öffentlich, nicht in Git
└── public/         ← Document-Root
    ├── .htaccess, demo.html, demo.js, check.js
    ├── index.html, script.js, chart.js, style.css
    └── api/
        ├── .htaccess
        ├── dashboard.php, check.php, demo.php
        ├── devices.php, readings.php, events.php, commands.php
        └── device/ingest.php, device/commands.php
```

## 2. Daten ohne Hardware: der Simulator

```bash
cd devices/node
cp device.config.example.json device.config.json   # apiUrl und deviceKey eintragen
node simulator.mjs
```

Für eure Challenge nehmt ihr den passenden Simulator aus [`challenges/`](../challenges/README.md), z.B. `node challenges/kicker-liga/simulator.mjs --verlauf 5`: Er liefert genau die Daten aus eurem vorausgefüllten Datenvertrag, auf Wunsch mit mehreren Tagen Vergangenheit.

Ihr braucht Node.js ab Version 18. Der allgemeine Simulator in `devices/node` spielt einen Raumklima-Sensor mit `temperatur`, `co2`, den Ereignissen `co2_hoch`/`co2_ok` und den Befehlen `lueften`, `intervall` und `ping`. Sobald euer Datenvertrag steht, ändert ihr `messen()` so, dass er eure echten Messgrössen liefert.

## 3. So ist das Dashboard gebaut

| Datei | Inhalt |
| --- | --- |
| `index.html` | Aufbau: Geräteliste, Kopplung, Detailansicht mit Diagrammen, Ereignissen und Befehlen |
| `script.js` | Logik in vier Abschnitten: Helfer, Geräte, Detail, Start. Aktualisiert sich alle 5 Sekunden. |
| `chart.js` | Liniendiagramm als SVG ohne Bibliothek, mit Lücken bei Offline-Zeiten und Min/Max-Band |
| `style.css` | Gestaltung im MMA-Look |

Das Dashboard ist euer **Werkzeug zum Testen**, nicht euer Produkt. Baut daneben die eigentliche Web-App für eure Nutzerinnen und Nutzer, oder baut das Dashboard komplett um. Zwei Regeln bleiben:

- API immer mit `mmaAuth.fetch(...)` aufrufen. Nur so geht der Login mit.
- Daten vom Server mit `textContent` einsetzen, nie mit `innerHTML`. Gerätenamen und Ereignis-Details können von anderen stammen.

Diagramm-Bibliotheken wie Chart.js oder D3 dürft ihr gerne verwenden. `chart.js` zeigt, was dahinter steckt.

## 4. Eigene Endpunkte

Kopiert einen bestehenden Endpunkt, z.B. `events.php`. Jeder Web-Endpunkt beginnt gleich:

```php
<?php
declare(strict_types=1);
require_once __DIR__ . '/../../app/auth.php';
require_once __DIR__ . '/../../app/db.php';
require_once __DIR__ . '/../../app/iot.php';

allow_methods('GET');
$config = require __DIR__ . '/../../app/load-config.php';
$user = mma_require_user($config);              // wer fragt?
$pdo = mma_db($config, $user);
$device = mma_find_device($pdo, $user, mma_device_id($_GET['device'] ?? null));  // darf die Person das?

// … eure Abfrage …
json_out($resultat);
```

Nützliche Helfer aus `app/`:

| Helfer | Wozu |
| --- | --- |
| `mma_require_user($config)` | Login prüfen, liefert `id`, `name`, `email` |
| `mma_find_device($pdo, $user, $id, 'read'/'command'/'owner')` | Gerät holen, wenn die Person es sehen bzw. steuern bzw. ändern darf |
| `query_int('name', standard, min, max)`, `query_name('name')` | URL-Parameter sicher lesen |
| `read_json()` | JSON-Body lesen |
| `sql_ms('spalte')` | SQL-Ausdruck: Zeitspalte als Millisekunden für JavaScript |
| `json_out($daten, $status)`, `json_error($status, 'Meldung')` | Antworten |

**Eigene Tabellen**, z.B. persönliche Einstellungen oder Bestleistungen, bekommen eine Spalte `user_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin` mit Fremdschlüssel auf `users(id)`. Beim Lesen und Schreiben immer mit `$user['id']` filtern. Neue Tabellen in `schema.sql` ergänzen **und** in phpMyAdmin importieren.

## 5. Zeitreihen in SQL

Das Herzstück jeder Auswertung: Werte nach Zeitfenstern gruppieren.

```sql
-- Durchschnitt pro 5 Minuten der letzten 24 Stunden
SELECT FLOOR(UNIX_TIMESTAMP(measured_at) / 300) * 300 AS fenster,
       AVG(value) AS mittel, MAX(value) AS spitze, COUNT(*) AS anzahl
FROM readings
WHERE device_id = 3 AND metric = 'co2'
  AND measured_at > UTC_TIMESTAMP() - INTERVAL 24 HOUR
GROUP BY fenster ORDER BY fenster;
```

```sql
-- Typischer Tagesverlauf: Durchschnitt pro Stunde, über alle Tage
-- Zeiten sind UTC. '+02:00' = Sommerzeit, '+01:00' = Winterzeit.
SELECT HOUR(CONVERT_TZ(measured_at, '+00:00', '+02:00')) AS stunde, AVG(value) AS mittel
FROM readings WHERE device_id = 3 AND metric = 'co2'
GROUP BY stunde ORDER BY stunde;
```

```sql
-- Wie oft pro Tag ist etwas passiert?
SELECT DATE(occurred_at) AS tag, COUNT(*) AS anzahl
FROM events WHERE device_id = 3 AND type = 'hang_ende'
GROUP BY tag ORDER BY tag;
```

```sql
-- Bestleistungen pro Gerät (Gerät geteilt, Ereignis mit {"spitze_kg": 52.4})
SELECT JSON_VALUE(data, '$.spitze_kg') AS spitze, occurred_at
FROM events WHERE device_id = 3 AND type = 'hang_ende'
ORDER BY CAST(JSON_VALUE(data, '$.spitze_kg') AS DECIMAL(8,2)) DESC LIMIT 10;
```

Probiert Abfragen zuerst in phpMyAdmin aus, dann baut ihr einen Endpunkt daraus.

## 6. Rückkanal: wie schnell?

Das Gerät holt Befehle ab, wenn es Daten sendet (Standard: alle 10 s). Reicht das nicht, stellt das Hardware-Duo zusätzlich ein Abhol-Intervall ein (`setCommandPollInterval(2000)` bzw. `commandPollMs: 2000`). Unter einer Sekunde wird es mit Shared Hosting unvernünftig: Dafür bräuchte es einen Dienst mit dauerhafter Verbindung (MQTT, WebSocket), den Hostpoint-Webhosting nicht bietet. Fragt eure Lehrperson, falls euer Projekt das wirklich braucht.

Für Interaktion vor Ort, ohne Server dazwischen, gibt es Web Serial und Web Bluetooth direkt im Browser (nur Chrome und Edge).
