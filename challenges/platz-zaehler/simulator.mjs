// Platz-Zähler (Kamera + KI) — Simulator für einen Velostand mit 24 Plätzen
//
// Start: node simulator.mjs                (live)
//        node simulator.mjs --verlauf 6    (zuerst 6 Tage Verlauf: Grundlage für Prognosen)
//
// Das echte Gerät ist ein Raspberry Pi mit Kamera, der alle 10 s Velos im Bild zählt.
// Bilder verlassen das Gerät nie. Gesendet werden nur Zahlen und Ereignisse.
//
// Messwerte:  belegt, frei (Plätze), konfidenz (0–1, mittlere Sicherheit der Erkennung)
// Ereignisse: ankunft / abfahrt {belegt}, voll {belegt}, wieder_frei {frei}
// Befehle:    kapazitaet {plaetze}, zone {x1, y1, x2, y2}, schwelle {konfidenz}

import { geraet, verlaufTage, verlaufSenden, zufall, runden, stunde, wochenende, sauberBeenden } from '../sim-helfer.mjs';

const device = geraet(import.meta.url);

let kapazitaet = 24;
let schwelle = 0.5;
let zone = { x1: 0, y1: 0.3, x2: 1, y2: 1 }; // nur hier zählt das echte Gerät (Anteile des Bildes)
let wirklich = 6;          // so viele Velos stehen tatsächlich da
const letzte = [6, 6, 6];  // letzte Rohzählungen für den Median
let gemeldet = 6;          // zuletzt gemeldete (geglättete) Zahl
let voll = false;

// ─── Wann kommen und gehen Leute? ───────────────────────────────────────────
// Pro Minute: Wahrscheinlichkeit für eine Ankunft bzw. Abfahrt.
function raten(t) {
  if (wochenende(t)) return { rein: 0.02, raus: 0.02 };
  const h = stunde(t);
  if (h >= 7 && h < 9) return { rein: 0.45, raus: 0.03 };
  if (h >= 11.5 && h < 13.5) return { rein: 0.12, raus: 0.12 };
  if (h >= 16 && h < 18.5) return { rein: 0.03, raus: 0.4 };
  if (h >= 9 && h < 16) return { rein: 0.05, raus: 0.04 };
  return { rein: 0.01, raus: 0.04 };
}

function bewegen(rein, raus) {
  if (Math.random() < rein && wirklich < kapazitaet) wirklich++;
  if (Math.random() < raus && wirklich > 0) wirklich--;
}

// ─── Auswertung auf dem Gerät ───────────────────────────────────────────────
// Das Modell übersieht ab und zu ein Velo (verdeckt, Schatten). Deshalb glättet
// das Gerät: Median der letzten 3 Zählungen. So flackert die Zahl nicht.
function zaehlen(t) {
  const dunkel = stunde(t) < 6.5 || stunde(t) > 20;
  const konfidenz = dunkel ? zufall(0.45, 0.7) : zufall(0.78, 0.96);
  const verpasst = Math.random() < (dunkel ? 0.3 : 0.08) ? 1 : 0;
  letzte.shift();
  letzte.push(Math.max(0, wirklich - verpasst));
  const median = [...letzte].sort((a, b) => a - b)[1];
  return { belegt: median, konfidenz };
}

function melden(t, { belegt, konfidenz }, mitMesswerten = true) {
  if (mitMesswerten) {
    device.reading('belegt', belegt, t);
    device.reading('frei', kapazitaet - belegt, t);
    device.reading('konfidenz', runden(konfidenz, 2), t);
  }
  if (konfidenz < schwelle) return; // zu unsicher: keine Ereignisse auslösen
  for (; gemeldet < belegt; gemeldet++) device.event('ankunft', { belegt: gemeldet + 1 }, t);
  for (; gemeldet > belegt; gemeldet--) device.event('abfahrt', { belegt: gemeldet - 1 }, t);
  if (!voll && belegt >= kapazitaet) { voll = true; device.event('voll', { belegt }, t); }
  if (voll && belegt <= kapazitaet - 2) { voll = false; device.event('wieder_frei', { frei: kapazitaet - belegt }, t); }
}

// ─── Befehle ────────────────────────────────────────────────────────────────
device.onCommand('kapazitaet', async (payload) => {
  const plaetze = Number(payload?.plaetze);
  if (!(Number.isInteger(plaetze) && plaetze >= 1 && plaetze <= 500)) throw new Error('plaetze: ganze Zahl 1–500');
  kapazitaet = plaetze;
  wirklich = Math.min(wirklich, kapazitaet);
  return `Kapazität ${plaetze} Plätze`;
});

device.onCommand('zone', async (payload) => {
  const { x1, y1, x2, y2 } = payload ?? {};
  const ok = [x1, y1, x2, y2].every((v) => typeof v === 'number' && v >= 0 && v <= 1) && x1 < x2 && y1 < y2;
  if (!ok) throw new Error('x1 < x2 und y1 < y2, alle zwischen 0 und 1 (Anteil der Bildbreite/-höhe)');
  zone = { x1, y1, x2, y2 };
  console.log('🔲 Neue Zählzone', zone);
  return `Zählzone ${Math.round((x2 - x1) * (y2 - y1) * 100)} % des Bildes`;
});

device.onCommand('schwelle', async (payload) => {
  const k = Number(payload?.konfidenz);
  if (!(k >= 0.1 && k <= 0.99)) throw new Error('konfidenz 0.1–0.99');
  schwelle = k;
  return `Ereignisse erst ab Konfidenz ${k}`;
});

// ─── Verlauf ────────────────────────────────────────────────────────────────
let minute = 0;
await verlaufSenden(device, verlaufTage(), 60_000, (t) => {
  const { rein, raus } = raten(t);
  bewegen(rein, raus);
  const zaehlung = zaehlen(t);
  melden(t, zaehlung, minute++ % 5 === 0); // Messwerte alle 5 min, Ereignisse sofort
});

// ─── Live: im Zeitraffer, damit ständig etwas passiert ─────────────────────
const timer = setInterval(() => {
  const t = Date.now();
  bewegen(0.3, 0.25);
  const zaehlung = zaehlen(t);
  melden(t, zaehlung);
  console.log(`🚲 ${zaehlung.belegt}/${kapazitaet} belegt (Konfidenz ${runden(zaehlung.konfidenz, 2)})`);
}, 10_000);

device.start();
console.log('🚲 Platz-Zähler-Simulator läuft. Beenden mit Ctrl+C.');
sauberBeenden(device, () => clearInterval(timer));
