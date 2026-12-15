// mma-device.mjs — Geräte-Client für Node.js (ab Version 18), ohne Abhängigkeiten.
// Läuft auf dem Raspberry Pi, auf dem Laptop oder überall, wo es Node gibt.
//
//   const device = new MmaDevice(loadConfig(import.meta.url));
//   device.onCommand('led', async (payload) => { … return 'LED an'; });
//   device.start();
//   device.reading('temperatur', 21.4);
//   device.event('tuer_offen', { dauer_s: 12 });
//
// Was der Client für euch erledigt:
//   - Werte puffern und gesammelt senden (Batching) statt ein Request pro Wert
//   - bei Netzproblemen später nochmals senden, ohne doppelte Einträge (Paket-ID)
//   - Befehle abholen, ausführen und quittieren
//   - Gerät bleibt «online», auch wenn gerade nichts gemessen wird

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const NAME = /^[a-z][a-z0-9_]{0,31}$/;

export class MmaDevice {
  #apiUrl;
  #key;
  #log;
  #uploadIntervalMs;
  #commandPollMs;
  #maxBuffer;
  #readings = [];
  #events = [];
  #pending = null; // Paket, das gesendet, aber noch nicht bestätigt wurde
  #bootId = randomBytes(4).toString('hex');
  #counter = 0;
  #handlers = new Map();
  #executed = []; // IDs bereits ausgeführter Befehle (falls eine Quittung verloren geht)
  #timers = [];
  #busy = false;
  #commandsPaused = false;

  /**
   * @param {object} options
   * @param {string} options.apiUrl          z.B. "https://mein-projekt.ch/api/"
   * @param {string} options.deviceKey       Geräteschlüssel aus der Web-App (mmad_…)
   * @param {number} [options.uploadIntervalMs=10000]  wie oft gesendet wird
   * @param {number} [options.commandPollMs=0]         zusätzlich Befehle abholen (0 = nur beim Senden)
   * @param {number} [options.maxBuffer=10000]         so viele Werte werden offline höchstens gepuffert
   * @param {(msg: string) => void} [options.log]
   */
  constructor({ apiUrl, deviceKey, uploadIntervalMs = 10_000, commandPollMs = 0, maxBuffer = 10_000, log = console.log }) {
    const url = new URL(apiUrl);
    const local = url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
    if ((!local && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash) throw new Error('apiUrl fehlt, z.B. "https://mein-projekt.ch/api/".');
    if (!/^mmad_[0-9a-f]{40}$/.test(deviceKey ?? '')) throw new Error('deviceKey fehlt oder hat das falsche Format (mmad_…).');
    this.#apiUrl = normalizeApiUrl(apiUrl);
    this.#key = deviceKey;
    this.#uploadIntervalMs = uploadIntervalMs;
    this.#commandPollMs = commandPollMs;
    this.#maxBuffer = maxBuffer;
    this.#log = log;
  }

  /** Einen Messwert puffern. t = Messzeit (Unix-Zeit in ms), Standard: jetzt. */
  reading(metric, value, t = Date.now()) {
    if (!NAME.test(metric)) throw new Error(`Ungültiger Name «${metric}»: klein, a–z, 0–9, _ und höchstens 32 Zeichen.`);
    if (typeof value === 'boolean') value = value ? 1 : 0;
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Messwert für «${metric}» muss eine Zahl sein.`);
    this.#readings.push({ metric, value, t: Math.round(t) });
    if (this.#readings.length > this.#maxBuffer) {
      this.#readings.shift();
      this.#log('⚠️  Puffer voll: ältester Messwert verworfen. Ist das Gerät schon lange offline?');
    }
  }

  /** Ein Ereignis puffern, optional mit Details (Objekt, max. 1000 Zeichen als JSON). */
  event(type, data = null, t = Date.now()) {
    if (!NAME.test(type)) throw new Error(`Ungültiger Ereignisname «${type}»: klein, a–z, 0–9, _ und höchstens 32 Zeichen.`);
    if (data !== null && JSON.stringify(data).length > 1000) throw new Error(`Details zu «${type}» sind zu gross (max. 1000 Zeichen JSON).`);
    this.#events.push({ type, data, t: Math.round(t) });
    if (this.#events.length > this.#maxBuffer) this.#events.shift();
  }

  /**
   * Reagiert auf einen Befehl aus der Web-App. Der Rückgabewert landet als «result»
   * in der Web-App. Wirft der Handler einen Fehler, gilt der Befehl als fehlgeschlagen.
   * name '*' fängt alle Befehle ohne eigenen Handler.
   */
  onCommand(name, handler) {
    this.#handlers.set(name, handler);
    return this;
  }

  /**
   * Befehle vorübergehend nicht ausführen (z.B. während alte Daten nachgeliefert werden).
   * Sie bleiben auf dem Server offen und kommen beim nächsten Abholen wieder.
   */
  pauseCommands(paused = true) {
    this.#commandsPaused = paused;
  }

  /** So viele Messwerte und Ereignisse warten im Puffer. */
  get buffered() {
    return this.#readings.length + this.#events.length + (this.#pending ? this.#pending.readings.length + this.#pending.events.length : 0);
  }

  /** Senden im Hintergrund starten. */
  start() {
    this.stop();
    this.#timers.push(setInterval(() => this.flush(), this.#uploadIntervalMs));
    if (this.#commandPollMs > 0) this.#timers.push(setInterval(() => this.pollCommands(), this.#commandPollMs));
    this.#log(`📡 Sende alle ${this.#uploadIntervalMs / 1000} s an ${this.#apiUrl}`);
    this.flush();
    return this;
  }

  stop() {
    this.#timers.forEach(clearInterval);
    this.#timers = [];
  }

  /** Jetzt senden: Puffer leeren, offene Befehle abholen. */
  async flush() {
    if (this.#busy) return;
    this.#busy = true;
    try {
      // Gibt es nichts zu senden, holen wir nur Befehle ab. Das hält das Gerät «online».
      if (!this.#pending && !this.#readings.length && !this.#events.length) {
        const answer = await this.#request('device/commands.php', 'GET');
        await this.#runCommands(answer.commands);
        return;
      }
      while (this.#pending || this.#readings.length || this.#events.length) {
        // Ein neues Paket bekommt eine neue ID. Ein fehlgeschlagenes Paket wird
        // unverändert mit derselben ID nochmals gesendet: So erkennt der Server Duplikate.
        this.#pending ??= {
          batch: `${this.#bootId}-${++this.#counter}`,
          readings: this.#readings.splice(0, 500),
          events: this.#events.splice(0, 100),
        };
        const answer = await this.#request('device/ingest.php', 'POST', this.#pending);
        const sent = this.#pending;
        this.#pending = null;
        this.#log(`✅ ${count(sent.readings.length, 'Messwert', 'Messwerte')}, ${count(sent.events.length, 'Ereignis', 'Ereignisse')} gesendet${answer.duplicate ? ' (war schon da)' : ''}`);
        await this.#runCommands(answer.commands);
      }
    } catch (error) {
      if (error.permanent) {
        // Der Server lehnt das Paket ab (z.B. falscher Name). Nochmals senden bringt nichts.
        this.#log(`❌ Paket verworfen: ${error.message}`);
        this.#pending = null;
      } else {
        const waiting = (this.#pending?.readings.length ?? 0) + this.#readings.length;
        this.#log(`⏳ Senden fehlgeschlagen (${error.message}). ${waiting} Messwerte warten auf den nächsten Versuch.`);
      }
    } finally {
      this.#busy = false;
    }
  }

  /** Nur Befehle abholen, ohne Daten zu senden. */
  async pollCommands() {
    if (this.#busy) return;
    this.#busy = true;
    try {
      const answer = await this.#request('device/commands.php', 'GET');
      await this.#runCommands(answer.commands);
    } catch (error) {
      this.#log(`⏳ Befehle abholen fehlgeschlagen: ${error.message}`);
    } finally {
      this.#busy = false;
    }
  }

  async #runCommands(commands = []) {
    if (this.#commandsPaused) return;
    for (const command of commands) {
      let ok = true;
      let result = null;
      if (this.#executed.includes(command.id)) {
        result = 'bereits ausgeführt'; // Quittung ging verloren: nur nochmals quittieren
      } else {
        const handler = this.#handlers.get(command.name) ?? this.#handlers.get('*');
        try {
          if (!handler) throw new Error(`Unbekannter Befehl «${command.name}»`);
          this.#log(`📥 Befehl «${command.name}» ${command.payload ? JSON.stringify(command.payload) : ''}`);
          result = (await handler(command.payload, command)) ?? null;
        } catch (error) {
          ok = false;
          result = error.message;
          this.#log(`⚠️  Befehl «${command.name}» fehlgeschlagen: ${error.message}`);
        }
        this.#executed.push(command.id);
        if (this.#executed.length > 100) this.#executed.shift();
      }
      await this.#request('device/commands.php', 'POST', {
        id: command.id,
        ok,
        result: result === null ? null : String(result).slice(0, 255),
      });
    }
  }

  async #request(path, method, body) {
    let response;
    try {
      response = await fetch(this.#apiUrl + path, {
        method,
        redirect: 'error',
        headers: { 'X-Device-Key': this.#key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new Error(`keine Verbindung: ${error.cause?.code ?? error.name}`);
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(`${response.status} ${data.error ?? response.statusText}`);
      // 400, 413, 415: Das Paket selbst ist falsch. 401: Schlüssel falsch → laut melden, Daten behalten.
      error.permanent = [400, 413, 415].includes(response.status);
      if (response.status === 401) this.#log('🔑 Der Server kennt diesen Geräteschlüssel nicht. Prüfe device.config.json.');
      throw error;
    }
    return data;
  }
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** apiUrl immer mit /api/ am Ende, egal ob mit oder ohne angegeben. */
function normalizeApiUrl(url) {
  const trimmed = url.replace(/\/+$/, '');
  return (trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`) + '/';
}

/**
 * Liest apiUrl und deviceKey aus device.config.json neben eurem Script
 * oder aus den Umgebungsvariablen MMA_API_URL und MMA_DEVICE_KEY.
 * Aufruf: loadConfig(import.meta.url)
 */
export function loadConfig(scriptUrl) {
  const file = join(dirname(fileURLToPath(scriptUrl)), 'device.config.json');
  let config = {};
  if (existsSync(file)) {
    try {
      config = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      throw new Error(`device.config.json ist kein gültiges JSON: ${error.message}`);
    }
  }
  config.apiUrl = process.env.MMA_API_URL ?? config.apiUrl;
  config.deviceKey = process.env.MMA_DEVICE_KEY ?? config.deviceKey;
  if (!config.apiUrl || !config.deviceKey) {
    throw new Error('Konfiguration fehlt: Kopiere device.config.example.json nach device.config.json und trage apiUrl und deviceKey ein.');
  }
  return config;
}
