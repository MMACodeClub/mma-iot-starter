// Kicker-Liga — Simulator
//
// Start: node simulator.mjs                (live)
//        node simulator.mjs --verlauf 5    (zuerst 5 Tage Spiele erzeugen)
//
// Das echte Gerät: zwei Lichtschranken pro Tor im Abstand von 5 cm. Der ESP32
// erkennt Tore und misst die Schussgeschwindigkeit aus der Zeit zwischen den
// beiden Lichtschranken. Wer spielt, weiss die Web-App, nicht das Gerät.
//
// Messwerte:  torschuss_kmh (bei jedem Tor)
// Ereignisse: spiel_start {spiel_id, bis}, tor {spiel_id, seite, kmh, stand},
//             korrektur {spiel_id, seite, tore, stand}, spiel_ende {spiel_id, sieger, stand, dauer_s},
//             spiel_abbruch {spiel_id, stand}
// Befehle:    spiel_start {spiel_id?, bis?}, spiel_abbruch, korrektur {seite, tore}

import { geraet, verlaufTage, verlaufSenden, zufall, runden, stunde, wochenende, sauberBeenden } from '../sim-helfer.mjs';

const device = geraet(import.meta.url);
const ABSTAND_M = 0.05; // Abstand der beiden Lichtschranken im Tor

let spiel = null;
let letzterBefehl = 0;
let ruhigSeit = Date.now();
let torTimer;

// ─── Auswertung auf dem Gerät ───────────────────────────────────────────────
// Der Ball unterbricht zuerst Lichtschranke 1, dann 2. Aus der Zeitdifferenz
// (gemessen mit micros() im Interrupt) folgt die Geschwindigkeit.
function geschwindigkeit(mikrosekunden) {
  return runden(ABSTAND_M / (mikrosekunden / 1e6) * 3.6, 1);
}

function starten(id, bis, t = Date.now()) {
  spiel = { id, bis, stand: { rot: 0, blau: 0 }, start: t, staerkeRot: zufall(0.35, 0.65) };
  device.event('spiel_start', { spiel_id: id, bis }, t);
}

function tor(t = Date.now()) {
  const seite = Math.random() < spiel.staerkeRot ? 'rot' : 'blau';
  const kmh = geschwindigkeit(zufall(3700, 15000)); // 12–48 km/h
  spiel.stand[seite]++;
  const stand = { ...spiel.stand };
  device.reading('torschuss_kmh', kmh, t);
  device.event('tor', { spiel_id: spiel.id, seite, kmh, stand }, t);
  if (t >= Date.now() - 1000) console.log(`⚽ Tor ${seite} mit ${kmh} km/h → ${stand.rot}:${stand.blau}`);
  if (stand[seite] >= spiel.bis) {
    device.event('spiel_ende', { spiel_id: spiel.id, sieger: seite, stand, dauer_s: Math.round((t - spiel.start) / 1000) }, t);
    spiel = null;
    ruhigSeit = t;
  }
}

// ─── Befehle ────────────────────────────────────────────────────────────────
device.onCommand('spiel_start', async (payload) => {
  if (spiel) throw new Error(`Es läuft schon Spiel ${spiel.id}. Zuerst spiel_abbruch senden.`);
  const bis = Number(payload?.bis ?? 10);
  if (!(Number.isInteger(bis) && bis >= 1 && bis <= 20)) throw new Error('bis: ganze Zahl 1–20');
  const id = String(payload?.spiel_id ?? `s${Date.now()}`).slice(0, 40);
  letzterBefehl = Date.now();
  starten(id, bis);
  return `Spiel ${id} läuft bis ${bis}`;
});

device.onCommand('spiel_abbruch', async () => {
  if (!spiel) throw new Error('Es läuft kein Spiel');
  device.event('spiel_abbruch', { spiel_id: spiel.id, stand: spiel.stand });
  const text = `Spiel ${spiel.id} abgebrochen bei ${spiel.stand.rot}:${spiel.stand.blau}`;
  spiel = null;
  ruhigSeit = Date.now();
  return text;
});

device.onCommand('korrektur', async (payload) => {
  if (!spiel) throw new Error('Es läuft kein Spiel');
  const seite = payload?.seite;
  const tore = Number(payload?.tore ?? -1);
  if (!['rot', 'blau'].includes(seite) || ![-1, 1].includes(tore)) throw new Error('seite: rot oder blau, tore: -1 oder 1');
  spiel.stand[seite] = Math.max(0, spiel.stand[seite] + tore);
  device.event('korrektur', { spiel_id: spiel.id, seite, tore, stand: { ...spiel.stand } });
  return `Stand jetzt ${spiel.stand.rot}:${spiel.stand.blau}`;
});

// ─── Verlauf: Mittags- und Feierabendspiele ─────────────────────────────────
await verlaufSenden(device, verlaufTage(), 3_600_000, (t, ende) => {
  const h = stunde(t);
  const spielzeit = !wochenende(t) && ((h >= 12 && h < 13.5) || (h >= 16 && h < 19));
  let zeit = t;
  for (let n = spielzeit ? Math.round(zufall(0, 3)) : 0; n > 0; n--) {
    if (zeit > ende) return;
    starten(`s${zeit}`, 10, zeit);
    while (spiel) {
      zeit += zufall(15, 70) * 1000;
      if (zeit > ende) { spiel = null; return; } // Verlauf endet jetzt, nicht in der Zukunft
      tor(zeit);
    }
    zeit += zufall(60, 300) * 1000;
  }
});

// ─── Live: Tore fallen, solange ein Spiel läuft ─────────────────────────────
// Damit ohne Web-App etwas passiert, startet der Simulator selbst ein kurzes Spiel,
// wenn eine Minute nichts läuft und seit 10 Minuten kein Befehl kam.
function naechstesTor() {
  torTimer = setTimeout(() => {
    if (spiel) tor();
    else if (Date.now() - ruhigSeit > 60_000 && Date.now() - letzterBefehl > 600_000) {
      starten(`auto${Date.now()}`, 5);
      console.log('🎮 Automatisches Demo-Spiel bis 5');
    }
    naechstesTor();
  }, zufall(6000, 20000));
}

device.start();
naechstesTor();
console.log('⚽ Kicker-Simulator läuft. Beenden mit Ctrl+C.');
sauberBeenden(device, () => clearTimeout(torTimer));
