"""mma_device.py — Geräte-Client für Python 3.8+, nur Standardbibliothek.

Für den Raspberry Pi, besonders wenn Kamera oder KI-Modelle im Spiel sind
(picamera2, OpenCV, Ollama … laufen meist in Python).

    from mma_device import MmaDevice, load_config

    device = MmaDevice(**load_config(__file__))

    @device.on_command("led")
    def led(payload, command):
        ...
        return "LED an"

    while True:
        device.reading("personen", 3)
        device.event("eintritt", {"richtung": "rein"})
        device.tick()          # sendet, wenn das Intervall um ist
        time.sleep(1)

Was der Client für euch erledigt: puffern, gesammelt senden, bei Netzproblemen
nochmals senden (ohne Duplikate dank Paket-ID), Befehle ausführen und quittieren.
"""

import json
import os
import re
import secrets
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

_NAME = re.compile(r"^[a-z][a-z0-9_]{0,31}$")
_KEY = re.compile(r"^mmad_[0-9a-f]{40}$")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class MmaError(Exception):
    def __init__(self, message, permanent=False):
        super().__init__(message)
        self.permanent = permanent


class MmaDevice:
    def __init__(self, apiUrl, deviceKey, upload_interval=10.0, max_buffer=10000, log=print):
        address = urlsplit(str(apiUrl))
        local = address.scheme == "http" and address.hostname in ("localhost", "127.0.0.1")
        if (address.scheme != "https" and not local) or address.username or address.password or address.query or address.fragment:
            raise ValueError('apiUrl fehlt, z.B. "https://mein-projekt.ch/api/".')
        if not _KEY.match(str(deviceKey)):
            raise ValueError("deviceKey fehlt oder hat das falsche Format (mmad_…).")
        url = apiUrl.rstrip("/")
        self.api_url = (url if url.endswith("/api") else url + "/api") + "/"
        self.key = deviceKey
        self.upload_interval = upload_interval
        self.max_buffer = max_buffer
        self.log = log
        self._readings = []
        self._events = []
        self._pending = None  # gesendet, aber noch nicht bestätigt
        self._boot_id = secrets.token_hex(4)
        self._counter = 0
        self._handlers = {}
        self._executed = []
        self._next_upload = 0.0
        self._commands_paused = False

    # ─── Daten sammeln ────────────────────────────────────────────────────────

    def reading(self, metric, value, t=None):
        """Einen Messwert puffern. t = Unix-Zeit in ms, Standard: jetzt."""
        if not _NAME.match(metric):
            raise ValueError(f"Ungültiger Name «{metric}»: klein, a–z, 0–9, _ und höchstens 32 Zeichen.")
        if isinstance(value, bool):
            value = 1 if value else 0
        if not isinstance(value, (int, float)) or value != value or value in (float("inf"), float("-inf")):
            raise ValueError(f"Messwert für «{metric}» muss eine Zahl sein.")
        self._readings.append({"metric": metric, "value": value, "t": t or _now_ms()})
        if len(self._readings) > self.max_buffer:
            self._readings.pop(0)
            self.log("⚠️  Puffer voll: ältester Messwert verworfen.")

    def event(self, type, data=None, t=None):
        """Ein Ereignis puffern, optional mit Details (dict, max. 1000 Zeichen als JSON)."""
        if not _NAME.match(type):
            raise ValueError(f"Ungültiger Ereignisname «{type}».")
        if data is not None and len(json.dumps(data)) > 1000:
            raise ValueError(f"Details zu «{type}» sind zu gross (max. 1000 Zeichen JSON).")
        self._events.append({"type": type, "data": data, "t": t or _now_ms()})
        if len(self._events) > self.max_buffer:
            self._events.pop(0)

    def on_command(self, name):
        """Decorator: Funktion(payload, command) reagiert auf einen Befehl.
        Rückgabewert = Resultat in der Web-App. Exception = fehlgeschlagen.
        name "*" fängt alle Befehle ohne eigenen Handler."""
        def register(handler):
            self._handlers[name] = handler
            return handler
        return register

    def pause_commands(self, paused=True):
        """Befehle vorübergehend nicht ausführen. Sie bleiben auf dem Server offen."""
        self._commands_paused = paused

    @property
    def buffered(self):
        """So viele Messwerte und Ereignisse warten im Puffer."""
        pending = len(self._pending["readings"]) + len(self._pending["events"]) if self._pending else 0
        return len(self._readings) + len(self._events) + pending

    # ─── Senden ───────────────────────────────────────────────────────────────

    def tick(self):
        """Oft aufrufen (z.B. in der Hauptschleife). Sendet, wenn das Intervall um ist."""
        if time.monotonic() >= self._next_upload:
            self._next_upload = time.monotonic() + self.upload_interval
            self.flush()

    def flush(self):
        """Jetzt senden und Befehle abholen."""
        try:
            if not (self._pending or self._readings or self._events):
                answer = self._request("device/commands.php", "GET")
                self._run_commands(answer.get("commands", []))
                return
            while self._pending or self._readings or self._events:
                if self._pending is None:
                    # Neues Paket, neue ID. Ein fehlgeschlagenes Paket geht unverändert
                    # mit derselben ID nochmals raus: So erkennt der Server Duplikate.
                    self._counter += 1
                    self._pending = {
                        "batch": f"{self._boot_id}-{self._counter}",
                        "readings": self._readings[:500],
                        "events": self._events[:100],
                    }
                    del self._readings[:500]
                    del self._events[:100]
                answer = self._request("device/ingest.php", "POST", self._pending)
                sent, self._pending = self._pending, None
                note = " (war schon da)" if answer.get("duplicate") else ""
                self.log(f"✅ {_count(len(sent['readings']), 'Messwert', 'Messwerte')}, "
                         f"{_count(len(sent['events']), 'Ereignis', 'Ereignisse')} gesendet{note}")
                self._run_commands(answer.get("commands", []))
        except MmaError as error:
            if error.permanent:
                self.log(f"❌ Paket verworfen: {error}")
                self._pending = None
            else:
                waiting = len(self._readings) + (len(self._pending["readings"]) if self._pending else 0)
                self.log(f"⏳ Senden fehlgeschlagen ({error}). {waiting} Messwerte warten.")

    def _run_commands(self, commands):
        if self._commands_paused:
            return
        for command in commands:
            ok, result = True, None
            if command["id"] in self._executed:
                result = "bereits ausgeführt"  # Quittung ging verloren: nur nochmals quittieren
            else:
                handler = self._handlers.get(command["name"]) or self._handlers.get("*")
                try:
                    if handler is None:
                        raise RuntimeError(f"Unbekannter Befehl «{command['name']}»")
                    self.log(f"📥 Befehl «{command['name']}» {json.dumps(command.get('payload'))}")
                    result = handler(command.get("payload"), command)
                except Exception as error:  # noqa: BLE001 – jeder Fehler wird gemeldet
                    ok, result = False, str(error)
                    self.log(f"⚠️  Befehl «{command['name']}» fehlgeschlagen: {error}")
                self._executed = (self._executed + [command["id"]])[-100:]
            self._request("device/commands.php", "POST", {
                "id": command["id"],
                "ok": ok,
                "result": None if result is None else str(result)[:255],
            })

    def _request(self, path, method, body=None):
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(self.api_url + path, data=data, method=method)
        request.add_header("X-Device-Key", self.key)
        if data is not None:
            request.add_header("Content-Type", "application/json")
        try:
            with urllib.request.build_opener(NoRedirect).open(request, timeout=10) as response:
                return json.loads(response.read() or b"{}")
        except urllib.error.HTTPError as error:
            try:
                message = json.loads(error.read()).get("error", error.reason)
            except ValueError:
                message = error.reason
            if error.code == 401:
                self.log("🔑 Der Server kennt diesen Geräteschlüssel nicht. Prüfe device.config.json.")
            # 400, 413, 415: Das Paket selbst ist falsch. Nochmals senden bringt nichts.
            raise MmaError(f"{error.code} {message}", permanent=error.code in (400, 413, 415)) from None
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            raise MmaError(f"keine Verbindung: {getattr(error, 'reason', error)}") from None


def _count(n, one, many):
    return f"{n} {one if n == 1 else many}"


def _now_ms():
    return int(time.time() * 1000)


def load_config(script_file):
    """Liest apiUrl und deviceKey aus device.config.json neben dem Script
    oder aus den Umgebungsvariablen MMA_API_URL und MMA_DEVICE_KEY."""
    path = os.path.join(os.path.dirname(os.path.abspath(script_file)), "device.config.json")
    config = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as file:
            config = json.load(file)
    config["apiUrl"] = os.environ.get("MMA_API_URL", config.get("apiUrl"))
    config["deviceKey"] = os.environ.get("MMA_DEVICE_KEY", config.get("deviceKey"))
    if not config["apiUrl"] or not config["deviceKey"]:
        raise SystemExit("Konfiguration fehlt: Kopiere device.config.example.json nach "
                         "device.config.json und trage apiUrl und deviceKey ein.")
    return {"apiUrl": config["apiUrl"], "deviceKey": config["deviceKey"]}
