// Hangboard-Trainer — Simulator
//
// Start: node simulator.mjs                (live)
//        node simulator.mjs --verlauf 5    (zuerst 5 Tage Trainingsverlauf erzeugen)
//
// Messwerte:  kraft_kg     alle 200 ms, nur während eines Hangs
// Ereignisse: hang_start, hang_ende {dauer_s, spitze_kg, mittel_kg, abfall_prozent, person},
//             session_start {person}, session_ende {person, haenge}, training_ende {…}
// Befehle:    session_start, session_ende, training {haengen_s, pause_s, wiederholungen}, tara

import { geraet, verlaufTage, verlaufSenden, zufall, rauschen, runden, sauberBeenden } from '../sim-helfer.mjs';

const device = geraet(import.meta.url);

let person = null;       // user_id der Person, die gerade trainiert (aus dem Befehl session_start)
let haenge = 0;          // Hänge in der laufenden Session
let beschaeftigt = false; // läuft gerade ein Hang oder ein Training?
let freiTimer;

// ─── Kraftverlauf eines Hangs ───────────────────────────────────────────────
// Schnell hoch, dann ermüdet die Person: Die Kraft fällt bis zum Ende um «abfall» ab.
function kraft(sekunde, dauer, spitze, abfall) {
  if (sekunde < 0.6) return spitze * (sekunde / 0.6);
  if (sekunde > dauer) return 0;
  return spitze * (1 - abfall * (sekunde - 0.6) / (dauer - 0.6)) + rauschen(0.6);
}

function spitzeVon(id) {
  // Jede Person hat ihre eigene Maximalkraft (aus der ID abgeleitet, damit sie stabil bleibt).
  const summe = [...(id ?? 'gast')].reduce((s, c) => s + c.charCodeAt(0), 0);
  return 38 + (summe % 18);
}

// Wertet einen Hang aus, wie es das echte Gerät tun soll: Spitze, Mittel, Abfall.
function auswerten(proben, dauer) {
  const werte = proben.map((p) => p.kg).filter((kg) => kg > 5);
  const spitze = Math.max(...werte);
  const mittel = werte.reduce((s, v) => s + v, 0) / werte.length;
  const ende = werte.slice(-5);
  const endMittel = ende.reduce((s, v) => s + v, 0) / ende.length;
  return {
    dauer_s: runden(dauer, 1),
    spitze_kg: runden(spitze, 1),
    mittel_kg: runden(mittel, 1),
    abfall_prozent: Math.round((1 - endMittel / spitze) * 100),
  };
}

// Ein Hang. live = Werte im Takt von 200 ms senden; sonst mit Zeitstempeln in der Vergangenheit.
async function hang({ start = Date.now(), dauer, wer = person, live = true }) {
  const spitze = spitzeVon(wer) + zufall(-2, 2);
  const abfall = zufall(0.08, 0.3);
  device.event('hang_start', { person: wer }, start);
  const proben = [];
  for (let s = 0; s <= dauer + 0.2; s += 0.2) {
    const kg = Math.max(0, kraft(s, dauer, spitze, abfall));
    const t = live ? Date.now() : start + s * 1000;
    proben.push({ kg });
    device.reading('kraft_kg', runden(kg, 1), t);
    if (live) await new Promise((r) => setTimeout(r, 200));
  }
  const ergebnis = { ...auswerten(proben, dauer), person: wer };
  device.event('hang_ende', ergebnis, live ? Date.now() : start + dauer * 1000);
  if (live) console.log(`🧗 Hang ${ergebnis.dauer_s} s, Spitze ${ergebnis.spitze_kg} kg, Abfall ${ergebnis.abfall_prozent} %`);
  haenge++;
  return ergebnis;
}

// ─── Befehle aus der Web-App ────────────────────────────────────────────────

device.onCommand('session_start', async (payload, command) => {
  // Wer den Befehl sendet, trainiert jetzt. So weiss das Gerät ohne RFID, wer hängt.
  person = command.user_id;
  haenge = 0;
  device.event('session_start', { person });
  return 'Session gestartet';
});

device.onCommand('session_ende', async () => {
  device.event('session_ende', { person, haenge });
  const text = `Session beendet, ${haenge} Hänge`;
  person = null;
  return text;
});

device.onCommand('training', async (payload) => {
  const haengen = Number(payload?.haengen_s ?? 7);
  const pause = Number(payload?.pause_s ?? 3);
  const wiederholungen = Number(payload?.wiederholungen ?? 6);
  if (!(haengen >= 3 && haengen <= 60 && pause >= 1 && pause <= 300 && wiederholungen >= 1 && wiederholungen <= 20)) {
    throw new Error('haengen_s 3–60, pause_s 1–300, wiederholungen 1–20');
  }
  if (beschaeftigt) throw new Error('Es läuft schon ein Hang oder Training');
  // Programm läuft im Hintergrund. Das echte Gerät piepst zu Beginn und Ende jedes Hangs.
  (async () => {
    beschaeftigt = true;
    let geschafft = 0;
    for (let i = 0; i < wiederholungen; i++) {
      // Gegen Ende schafft man nicht mehr jeden Hang ganz.
      const dauer = Math.random() < i / (wiederholungen * 3) ? haengen * zufall(0.5, 0.9) : haengen;
      await hang({ dauer });
      if (dauer >= haengen) geschafft++;
      await new Promise((r) => setTimeout(r, pause * 1000));
    }
    device.event('training_ende', { person, wiederholungen, geschafft, haengen_s: haengen, pause_s: pause });
    beschaeftigt = false;
  })();
  return `Training gestartet: ${wiederholungen} × ${haengen} s, Pause ${pause} s`;
});

device.onCommand('tara', async () => 'Nullpunkt gesetzt');

// ─── Ab und zu hängt jemand frei (damit sich ohne Befehle etwas tut) ────────

function freiNaechster() {
  freiTimer = setTimeout(async () => {
    if (!beschaeftigt) {
      beschaeftigt = true;
      await hang({ dauer: zufall(5, 11) });
      beschaeftigt = false;
    }
    freiNaechster();
  }, zufall(40_000, 80_000));
}

// ─── Verlauf: Trainings der letzten Tage ────────────────────────────────────

const demoPersonen = ['u_demo_lea', 'u_demo_tim', 'u_demo_noah'];
await verlaufSenden(device, verlaufTage(), 3_600_000, (t, ende) => {
  // Pro Stunde: abends wahrscheinlicher ein Training
  const h = new Date(t).getHours();
  if (t > ende - 3_600_000 || Math.random() > (h >= 17 && h <= 21 ? 0.5 : 0.04)) return;
  const wer = demoPersonen[Math.floor(Math.random() * demoPersonen.length)];
  device.event('session_start', { person: wer }, t);
  let start = t + 60_000;
  const anzahl = Math.round(zufall(4, 8));
  for (let i = 0; i < anzahl; i++) {
    const dauer = zufall(6, 10);
    hang({ start, dauer, wer, live: false });
    start += (dauer + zufall(3, 120)) * 1000;
  }
  device.event('session_ende', { person: wer, haenge: anzahl }, start);
});

device.start();
freiNaechster();
console.log('🧗 Hangboard-Simulator läuft. Beenden mit Ctrl+C.');
sauberBeenden(device, () => clearTimeout(freiTimer));
