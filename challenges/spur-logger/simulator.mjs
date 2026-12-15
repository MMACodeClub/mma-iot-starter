// Spur-Logger — Simulator für einen GPS-Logger auf einer Rundtour bei Chur
//
// Start: node simulator.mjs                (live)
//        node simulator.mjs --verlauf 4    (zuerst 4 Tage Touren erzeugen)
//
// Das echte Gerät ist unterwegs und oft offline. Es puffert alles und liefert
// nach, sobald es wieder Netz hat (Handy-Hotspot, WLAN zu Hause). Der Simulator
// spielt das mit «Funklöchern» nach: Die Zeitstempel bleiben richtig.
//
// Messwerte:  lat, lon (Grad), hoehe_m, kmh (alle 5 s)
// Ereignisse: tour_start {modus}, pause {dauer_s}, sprung {airtime_ms}, sturz {g_max},
//             tour_ende {distanz_km, hoehenmeter, dauer_min, modus}
// Befehle:    tour_start {modus?}, tour_ende, modus {name}, intervall {sekunden}

import { geraet, verlaufTage, verlaufSenden, zufall, rauschen, runden, sauberBeenden } from '../sim-helfer.mjs';

const device = geraet(import.meta.url);
const TEMPO = { velo: 18, wandern: 4.5, ski: 28 };

// ─── Strecke: eine Runde von 590 bis 840 m ü. M. ────────────────────────────
const ZENTRUM = { lat: 46.8508, lon: 9.532 };
const RUNDE_KM = 10; // Länge einer Runde
function ort(phase) {
  return {
    lat: ZENTRUM.lat + 0.014 * Math.sin(phase),
    lon: ZENTRUM.lon + 0.022 * Math.cos(phase),
    hoehe: 590 + 250 * (1 - Math.cos(phase)) / 2,
  };
}

// Distanz zwischen zwei GPS-Punkten in km (Haversine). Rechnet das Gerät selbst.
function distanzKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// ─── Tour-Zustand und Auswertung auf dem Gerät ──────────────────────────────
let tour = null;
let intervallMs = 5000;

function tourStarten(modus, t) {
  tour = { modus, start: t, phase: Math.random() * 6, letzter: null, distanz: 0, hoehenmeter: 0, basis: null, pauseSeit: null };
  device.event('tour_start', { modus }, t);
}

function tourBeenden(t) {
  const zusammenfassung = {
    distanz_km: runden(tour.distanz, 2),
    hoehenmeter: Math.round(tour.hoehenmeter),
    dauer_min: Math.round((t - tour.start) / 60_000),
    modus: tour.modus,
  };
  device.event('tour_ende', zusammenfassung, t);
  tour = null;
  return zusammenfassung;
}

function schritt(t, sekunden, pausieren) {
  const kmh = pausieren ? zufall(0, 0.5) : Math.max(0, TEMPO[tour.modus] * (1 + 0.35 * Math.sin(tour.phase)) + rauschen(1));
  tour.phase += (kmh / 3600 * sekunden) / RUNDE_KM * 2 * Math.PI;
  const p = ort(tour.phase);
  const gps = { lat: p.lat + rauschen(0.00002), lon: p.lon + rauschen(0.00003), hoehe: p.hoehe + rauschen(1.5) };

  device.reading('lat', runden(gps.lat, 6), t);
  device.reading('lon', runden(gps.lon, 6), t);
  device.reading('hoehe_m', runden(gps.hoehe, 1), t);
  device.reading('kmh', runden(kmh, 1), t);

  // Distanz nur bei Bewegung zählen, sonst sammelt das GPS-Rauschen im Stand Meter.
  if (tour.letzter && kmh > 1) tour.distanz += distanzKm(tour.letzter, gps);
  tour.letzter = gps;
  // Höhenmeter mit Hysterese: erst ab 3 m Anstieg zählen. Sonst addiert sich das Rauschen.
  if (tour.basis === null || gps.hoehe < tour.basis) tour.basis = gps.hoehe;
  if (gps.hoehe - tour.basis >= 3) { tour.hoehenmeter += gps.hoehe - tour.basis; tour.basis = gps.hoehe; }

  // Pause erkennen: 30 s fast kein Tempo
  if (kmh < 1) tour.pauseSeit ??= t;
  else if (tour.pauseSeit !== null) {
    const dauer = (t - tour.pauseSeit) / 1000;
    if (dauer >= 30) device.event('pause', { dauer_s: Math.round(dauer) }, tour.pauseSeit);
    tour.pauseSeit = null;
  }
  // Selten: Sprung (Beschleunigungssensor fast schwerelos) oder Sturz (Spitze > 4 g)
  if (tour.modus !== 'wandern' && Math.random() < sekunden / 900) device.event('sprung', { airtime_ms: Math.round(zufall(180, 650)) }, t);
  if (Math.random() < sekunden / 20000) device.event('sturz', { g_max: runden(zufall(4.2, 7.5), 1) }, t);
  return kmh;
}

// ─── Befehle ────────────────────────────────────────────────────────────────
device.onCommand('tour_start', async (payload) => {
  if (tour) throw new Error('Es läuft schon eine Tour');
  const modus = payload?.modus ?? 'velo';
  if (!TEMPO[modus]) throw new Error(`modus: ${Object.keys(TEMPO).join(', ')}`);
  tourStarten(modus, Date.now());
  return `Tour gestartet (${modus})`;
});

device.onCommand('tour_ende', async () => {
  if (!tour) throw new Error('Es läuft keine Tour');
  const z = tourBeenden(Date.now());
  return `${z.distanz_km} km, ${z.hoehenmeter} Hm, ${z.dauer_min} min`;
});

device.onCommand('modus', async (payload) => {
  if (!TEMPO[payload?.name]) throw new Error(`name: ${Object.keys(TEMPO).join(', ')}`);
  if (tour) tour.modus = payload.name;
  return `Modus ${payload.name}`;
});

device.onCommand('intervall', async (payload) => {
  const s = Number(payload?.sekunden);
  if (!(s >= 1 && s <= 300)) throw new Error('sekunden 1–300');
  intervallMs = s * 1000;
  return `GPS-Intervall ${s} s`;
});

// ─── Verlauf: etwa eine Tour pro Tag ────────────────────────────────────────
let geplant = null;
await verlaufSenden(device, verlaufTage(), 15_000, (t, ende) => {
  const tag = Math.floor(t / 86_400_000);
  if (geplant?.tag !== tag) {
    geplant = {
      tag,
      start: tag * 86_400_000 + zufall(6, 16) * 3_600_000,
      dauer: zufall(30, 100) * 60_000,
      modus: ['velo', 'wandern', 'velo'][tag % 3],
      erledigt: false,
    };
  }
  const startfenster = t >= geplant.start && t < geplant.start + 60_000;
  if (!tour && !geplant.erledigt && startfenster && t + geplant.dauer < ende) tourStarten(geplant.modus, t);
  if (tour) {
    schritt(t, 15, Math.random() < 0.04);
    if (t >= geplant.start + geplant.dauer) {
      tourBeenden(t);
      geplant.erledigt = true;
    }
  }
});
tour = null;

// ─── Live mit Funklöchern ───────────────────────────────────────────────────
tourStarten('velo', Date.now());
let funkloch = false;
let timer;
function messen() {
  timer = setTimeout(() => {
    if (tour) schritt(Date.now(), intervallMs / 1000, Math.random() < 0.03);
    // Ab und zu Funkloch: nicht senden, nur puffern. Danach wird alles nachgeliefert.
    if (!funkloch && Math.random() < intervallMs / 120_000) {
      funkloch = true;
      device.stop();
      console.log('📴 Funkloch: puffere …');
      setTimeout(() => {
        funkloch = false;
        console.log(`📶 Wieder Netz: liefere ${device.buffered} Werte nach`);
        device.start();
      }, zufall(40_000, 90_000));
    }
    messen();
  }, intervallMs);
}

device.start();
messen();
console.log('🚴 Spur-Logger-Simulator läuft. Beenden mit Ctrl+C.');
sauberBeenden(device, () => clearTimeout(timer));
