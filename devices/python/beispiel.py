"""beispiel.py — Vorlage für ein Gerät auf dem Raspberry Pi.

Start:  python3 beispiel.py
(vorher device.config.example.json nach device.config.json kopieren und ausfüllen)

Misst die CPU-Temperatur des Pi (auf dem Laptop: simuliert) und erkennt
«heiss»/«normal» mit Hysterese. Ersetzt messen() durch eure Sensoren, Kamera
oder euer KI-Modell. Faustregel: Schickt Bedeutung, nicht Rohdaten.
Ein Bild verlässt das Gerät nicht, «3 Personen erkannt» schon.
"""

import random
import time

from mma_device import MmaDevice, load_config

device = MmaDevice(**load_config(__file__), upload_interval=10)

mess_intervall = 2.0
heiss = False


def cpu_temperatur():
    try:
        with open("/sys/class/thermal/thermal_zone0/temp") as file:
            return int(file.read()) / 1000
    except OSError:
        return 45 + random.uniform(-3, 3)  # kein Pi: simulieren


def messen():
    global heiss
    temperatur = round(cpu_temperatur(), 1)
    device.reading("cpu_temperatur", temperatur)

    # Hier zum Beispiel: Kamerabild holen, Modell laufen lassen, nur das Resultat senden.
    # personen = modell.zaehle_personen(kamera.capture_array())
    # device.reading("personen", personen)

    # Ereignis mit Hysterese: Alarm ab 70 °C, Entwarnung erst unter 65 °C.
    if not heiss and temperatur > 70:
        heiss = True
        device.event("heiss", {"grad": temperatur})
    elif heiss and temperatur < 65:
        heiss = False
        device.event("normal", {"grad": temperatur})


@device.on_command("intervall")
def intervall(payload, command):
    global mess_intervall
    sekunden = float((payload or {}).get("sekunden", 0))
    if not 0.5 <= sekunden <= 3600:
        raise ValueError("sekunden muss zwischen 0.5 und 3600 liegen")
    mess_intervall = sekunden
    return f"Messintervall jetzt {sekunden} s"


@device.on_command("ping")
def ping(payload, command):
    return "pong"


print("🍓 Gerät läuft. Beenden mit Ctrl+C.")
try:
    while True:
        messen()
        device.tick()
        time.sleep(mess_intervall)
except KeyboardInterrupt:
    device.flush()  # zum Schluss alles senden
