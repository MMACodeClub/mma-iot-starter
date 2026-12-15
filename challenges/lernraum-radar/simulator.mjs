// Lernraum-Radar — Simulator
//
// Start: node simulator.mjs                (live)
//        node simulator.mjs --verlauf 5    (zuerst 5 Tage Verlauf, z.B. für Prognosen)
// Mehrere Räume? Koppelt mehrere Geräte und startet den Simulator mehrmals
// (je ein Ordner mit eigener device.config.json oder MMA_DEVICE_KEY=… davor).
//
// Messwerte:  schall_db (alle 2 s, Mittel über 2 s), co2 (ppm), temperatur (°C), feuchte (%) alle 10 s
// Ereignisse: laut {db_max} / wieder_ruhig {dauer_s, db_max}, co2_hoch / co2_ok {ppm}, fokus_ende {…}
// Befehle:    ampel {farbe}, fokus {minuten}, schwellen {laut_db, co2_ppm}

import { geraet, verlaufTage, verlaufSenden, zufall, rauschen, runden, stunde, wochenende, sauberBeenden } from '../sim-helfer.mjs';

const device = geraet(import.meta.url);
let schwellen = { laut_db: 62, co2_ppm: 1000 };

// ─── Raummodell ─────────────────────────────────────────────────────────────
// Wie viele Leute sind im Raum? Unterricht 8–12 und 13–17 Uhr, Wochenende leer.
function belegung(t) {
  if (wochenende(t)) return 0;
  const h = stunde(t);
  if ((h >= 8 && h < 12) || (h >= 13 && h < 17)) return 0.6 + 0.4 * Math.sin(h * 1.7) ** 2;
  if (h >= 7 && h < 18) return 0.15;
  return 0;
}

let co2 = 480;
let gespraech = 0; // verbleibende Sekunden eines lauten Gesprächs
function schritt(t, sekunden, b = belegung(t)) {
  // CO₂ steigt mit Menschen, sinkt langsam durch Lüftung
  co2 += sekunden * (b * 0.9 - (co2 - 420) * 0.0006);
  if (Math.random() < sekunden / 3600 * b * 2) co2 = 480 + zufall(0, 60); // jemand lüftet
  // Lautstärke: Grundrauschen + Gespräche
  if (gespraech <= 0 && Math.random() < sekunden / 60 * b) gespraech = zufall(5, 45);
  const anteil = Math.min(1, Math.max(0, gespraech) / sekunden); // Anteil des Zeitschritts mit Gespräch
  gespraech -= sekunden;
  const db = 34 + b * 10 + anteil * zufall(18, 30) + rauschen(1.5);
  const temperatur = 20.5 + b * 2 + 0.6 * Math.sin(stunde(t) / 24 * 2 * Math.PI) + rauschen(0.05);
  const feuchte = 38 + b * 8 + rauschen(0.5);
  return { db, co2, temperatur, feuchte };
}

// ─── Erkennung auf dem Gerät: laut/ruhig und CO₂ mit Hysterese ──────────────
let lautSeit = null, lautMax = 0, lautZaehler = 0, co2Alarm = false;
function erkennen(t, { db, co2: ppm }) {
  if (lautSeit === null) {
    // Erst «laut», wenn 2 Messungen hintereinander über der Schwelle liegen (kein Fehlalarm bei einem Knall).
    lautZaehler = db > schwellen.laut_db ? lautZaehler + 1 : 0;
    if (lautZaehler >= 2) { lautSeit = t; lautMax = db; device.event('laut', { db_max: runden(db) }, t); }
  } else {
    lautMax = Math.max(lautMax, db);
    if (db < schwellen.laut_db - 5) {
      device.event('wieder_ruhig', { dauer_s: Math.round((t - lautSeit) / 1000), db_max: runden(lautMax) }, t);
      lautSeit = null;
      lautZaehler = 0;
    }
  }
  if (!co2Alarm && ppm > schwellen.co2_ppm) { co2Alarm = true; device.event('co2_hoch', { ppm: Math.round(ppm) }, t); }
  if (co2Alarm && ppm < schwellen.co2_ppm - 100) { co2Alarm = false; device.event('co2_ok', { ppm: Math.round(ppm) }, t); }
}

// ─── Fokuszeit: Mittel der Lautstärke über die Fokuszeit ────────────────────
let fokus = null;
device.onCommand('fokus', async (payload) => {
  const minuten = Number(payload?.minuten);
  if (!(minuten >= 1 && minuten <= 120)) throw new Error('minuten muss zwischen 1 und 120 liegen');
  fokus = { bis: Date.now() + minuten * 60_000, minuten, summe: 0, n: 0 };
  return `Fokuszeit ${minuten} min gestartet, LED-Ring pulsiert`;
});

device.onCommand('ampel', async (payload) => {
  const farben = ['gruen', 'gelb', 'rot', 'aus'];
  if (!farben.includes(payload?.farbe)) throw new Error(`farbe muss eine von ${farben.join(', ')} sein`);
  return `Ampel ${payload.farbe}`;
});

device.onCommand('schwellen', async (payload) => {
  const neu = { ...schwellen, ...payload };
  if (!(neu.laut_db >= 40 && neu.laut_db <= 100 && neu.co2_ppm >= 600 && neu.co2_ppm <= 3000)) {
    throw new Error('laut_db 40–100, co2_ppm 600–3000');
  }
  schwellen = { laut_db: Number(neu.laut_db), co2_ppm: Number(neu.co2_ppm) };
  return `Schwellen: laut ab ${schwellen.laut_db} dB, CO₂ ab ${schwellen.co2_ppm} ppm`;
});

// ─── Verlauf ────────────────────────────────────────────────────────────────
// Im Verlauf eine Minute pro Schritt (statt 2 s): genug für Tagesprofile.
await verlaufSenden(device, verlaufTage(), 60_000, (t) => {
  const werte = schritt(t, 60);
  device.reading('schall_db', runden(werte.db), t);
  device.reading('co2', Math.round(werte.co2), t);
  device.reading('temperatur', runden(werte.temperatur), t);
  device.reading('feuchte', Math.round(werte.feuchte), t);
  erkennen(t, werte);
});

// ─── Live ───────────────────────────────────────────────────────────────────
// Live ist der Raum immer belegt, damit sich auch abends etwas tut.
let zaehler = 0;
const timer = setInterval(() => {
  const t = Date.now();
  const werte = schritt(t, 2, Math.max(belegung(t), 0.7));
  const db = werte.db;
  device.reading('schall_db', runden(db), t);
  if (zaehler++ % 5 === 0) {
    device.reading('co2', Math.round(werte.co2), t);
    device.reading('temperatur', runden(werte.temperatur), t);
    device.reading('feuchte', Math.round(werte.feuchte), t);
  }
  erkennen(t, { ...werte, db });
  if (fokus) {
    fokus.summe += db;
    fokus.n++;
    if (t >= fokus.bis) {
      device.event('fokus_ende', { minuten: fokus.minuten, mittel_db: runden(fokus.summe / fokus.n) }, t);
      console.log(`🎯 Fokuszeit vorbei, Mittel ${runden(fokus.summe / fokus.n)} dB`);
      fokus = null;
    }
  }
}, 2000);

device.start();
console.log('📚 Lernraum-Radar-Simulator läuft. Beenden mit Ctrl+C.');
sauberBeenden(device, () => clearInterval(timer));
