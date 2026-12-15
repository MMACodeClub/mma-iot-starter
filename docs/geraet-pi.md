# Hardware-Duo: Raspberry Pi (oder Laptop)

Für Geräte mit Betriebssystem gibt es zwei Clients mit denselben Fähigkeiten wie die ESP32-Vorlage: puffern, gesammelt senden, ohne Duplikate wiederholen, Befehle ausführen und quittieren.

| | Node.js | Python |
| --- | --- | --- |
| Ordner | `devices/node/` | `devices/python/` |
| Version | ab 18 | ab 3.8 |
| Abhängigkeiten | keine | keine (nur Standardbibliothek) |
| Vorlage | `simulator.mjs` | `beispiel.py` |
| Gut für | Sensoren über GPIO/I²C mit JS, Schnittstellen zu Web-Diensten | Kamera (`picamera2`, OpenCV), KI-Modelle, die meisten Sensor-Bibliotheken |

## 1. Einrichten

```bash
git clone https://github.com/euer-team/euer-repo.git
cd euer-repo/devices/node          # oder devices/python
cp device.config.example.json device.config.json
nano device.config.json             # apiUrl und deviceKey eintragen
```

Den Inhalt für `device.config.json` zeigt euch die Web-App beim Koppeln eines Geräts zum Kopieren an.

Node.js auf dem Pi: `sudo apt install nodejs`, danach mit `node --version` prüfen (mindestens 18).

## 2. Starten

```bash
node simulator.mjs        # Node
python3 beispiel.py       # Python
```

Beenden mit `Ctrl+C`: Beide schicken vorher noch einmal alles ab, was im Puffer liegt.

## 3. Euer Gerät bauen

**Node:**

```js
import { MmaDevice, loadConfig } from './mma-device.mjs';

const device = new MmaDevice({ ...loadConfig(import.meta.url), uploadIntervalMs: 10_000 });

device.onCommand('led', async (payload) => {
  // … LED schalten …
  return payload?.an ? 'LED an' : 'LED aus';     // erscheint in der Web-App
});

setInterval(() => {
  device.reading('lautstaerke_db', messeLautstaerke());
}, 1000);

device.start();
```

**Python:**

```python
from mma_device import MmaDevice, load_config

device = MmaDevice(**load_config(__file__), upload_interval=10)

@device.on_command("led")
def led(payload, command):
    ...
    return "LED an"

while True:
    device.reading("personen", zaehle_personen())
    device.tick()            # sendet, wenn das Intervall um ist
    time.sleep(1)
```

| Methode | Node | Python |
| --- | --- | --- |
| Messwert | `device.reading(name, wert, t?)` | `device.reading(name, wert, t=None)` |
| Ereignis | `device.event(typ, daten?, t?)` | `device.event(typ, daten=None, t=None)` |
| Befehl | `device.onCommand(name, async (payload, cmd) => …)` | `@device.on_command(name)` |
| Senden | automatisch nach `device.start()` | `device.tick()` in der Schleife |
| Sofort senden | `await device.flush()` | `device.flush()` |
| Werte im Puffer | `device.buffered` | `device.buffered` |
| Befehle pausieren | `device.pauseCommands()` | `device.pause_commands()` |

`t` ist die Messzeit als Unix-Zeit in ms. Ohne Angabe gilt «jetzt». Der zweite Parameter eines Befehls-Handlers enthält den ganzen Befehl, z.B. `command.user_id`: wer ihn gesendet hat. Ein Handler, der einen Fehler wirft, meldet den Befehl als fehlgeschlagen. Mit dem Namen `'*'` fangt ihr alle Befehle ohne eigenen Handler.

## 4. Kamera und KI

Bilder und Audio gehören auf das Gerät, nicht in die Datenbank. Das Gerät wertet aus und schickt die Bedeutung:

```python
bild = kamera.capture_array()
personen = modell.zaehle(bild)          # z.B. Objekterkennung
device.reading("personen", personen)
if personen > 0 and vorher == 0:
    device.event("jemand_da")
```

Gute Gründe dafür: weniger Daten, schneller, und vor allem **Datenschutz**. Siehe [datenschutz.md](datenschutz.md).

Für Text, den ein Sprach- oder Vision-Modell auf dem Pi erzeugt, eignen sich Ereignisse mit `data`, z.B. `device.event("beschreibung", {"text": "Velo, rot, abgestellt"})`. Höchstens 1000 Zeichen JSON pro Ereignis.

## 5. Autostart für den Feldtest

Für einen Dauertest über 48 Stunden soll das Gerät nach einem Stromausfall von selbst wieder starten. Mit systemd:

```ini
# /etc/systemd/system/mma-geraet.service
[Unit]
Description=MMA Gerät
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=/home/pi/euer-repo/devices/python
ExecStart=/usr/bin/python3 -u beispiel.py
Restart=always
RestartSec=10
User=pi

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now mma-geraet     # einschalten und starten
journalctl -u mma-geraet -f                # Ausgabe live ansehen
```

Für Node ersetzt ihr `ExecStart` durch `/usr/bin/node simulator.mjs` und den Ordner durch `devices/node`.
