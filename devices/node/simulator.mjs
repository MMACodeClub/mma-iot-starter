// simulator.mjs — ein Gerät ohne Hardware.
//
// Fürs Web-Duo: Damit habt ihr ab Tag 1 echte Daten im Dashboard, auch wenn
// die Hardware noch auf dem Labortisch liegt.
// Fürs Hardware-Duo mit Raspberry Pi: Kopiert diese Datei und ersetzt die
// simulierten Werte in messen() durch eure Sensoren.
//
// Start:  node simulator.mjs
// (vorher device.config.example.json nach device.config.json kopieren und ausfüllen)
//
// Simuliert wird ein Raumklima-Sensor:
//   Messwerte:  temperatur (°C), co2 (ppm)
//   Ereignisse: co2_hoch, co2_ok (mit Hysterese, damit es nicht flackert)
//   Befehle:    lueften, intervall {"sekunden": 5}, ping

import { MmaDevice, loadConfig } from './mma-device.mjs';

const device = new MmaDevice({ ...loadConfig(import.meta.url), uploadIntervalMs: 10_000 });

// ─── Zustand ──────────────────────────────────────────────────────────────────
let messIntervallMs = 2000;
let co2 = 650;
let co2Alarm = false;
let timer;

// ─── Sensoren (hier kommen eure echten Sensoren hin) ──────────────────────────
function messen() {
  const minute = Date.now() / 60_000;
  const temperatur = 22 + 1.5 * Math.sin(minute / 10 * 2 * Math.PI) + (Math.random() - 0.5) * 0.2;
  co2 += 4 + (Math.random() - 0.4) * 15; // Menschen im Raum: CO₂ steigt langsam
  co2 = Math.max(420, co2);

  device.reading('temperatur', Number(temperatur.toFixed(2)));
  device.reading('co2', Math.round(co2));

  // ─── Ereignis mit Hysterese ─────────────────────────────────────────────────
  // Zwei Schwellen statt einer: Alarm ab 1000 ppm, Entwarnung erst unter 900 ppm.
  // Mit nur einer Schwelle würde der Wert um 1000 herum ständig hin- und herspringen.
  if (!co2Alarm && co2 > 1000) {
    co2Alarm = true;
    device.event('co2_hoch', { ppm: Math.round(co2) });
    console.log(`🔴 CO₂ hoch: ${Math.round(co2)} ppm`);
  } else if (co2Alarm && co2 < 900) {
    co2Alarm = false;
    device.event('co2_ok', { ppm: Math.round(co2) });
    console.log(`🟢 CO₂ wieder ok: ${Math.round(co2)} ppm`);
  }
}

function messungStarten() {
  clearInterval(timer);
  timer = setInterval(messen, messIntervallMs);
}

// ─── Befehle aus der Web-App ──────────────────────────────────────────────────
device.onCommand('lueften', async () => {
  co2 = 500 + Math.random() * 50;
  return `Fenster auf, CO₂ jetzt ${Math.round(co2)} ppm`;
});

device.onCommand('intervall', async (payload) => {
  const sekunden = Number(payload?.sekunden);
  if (!(sekunden >= 0.5 && sekunden <= 3600)) throw new Error('sekunden muss zwischen 0.5 und 3600 liegen');
  messIntervallMs = sekunden * 1000;
  messungStarten();
  return `Messintervall jetzt ${sekunden} s`;
});

device.onCommand('ping', async () => 'pong');

// ─── Los geht's ───────────────────────────────────────────────────────────────
messungStarten();
device.start();
console.log('🧪 Simulator läuft. Beenden mit Ctrl+C.');

// Beim Beenden noch einmal senden, damit nichts verloren geht.
process.on('SIGINT', async () => {
  clearInterval(timer);
  device.stop();
  await device.flush();
  process.exit(0);
});
