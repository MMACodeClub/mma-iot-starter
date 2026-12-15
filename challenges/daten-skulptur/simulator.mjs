// Daten-Skulptur — Simulator
//
// Start: node simulator.mjs                (live)
//        node simulator.mjs --verlauf 3    (zuerst 3 Tage Besuche erzeugen)
//
// Das echte Gerät: 8 Servos oder LED-Säulen zeigen 8 Werte, ein ToF-Sensor misst,
// wie nah jemand davorsteht. Die Web-App sammelt Stimmen und schickt das Ergebnis.
//
// Messwerte:  abstand_cm (alle 2 s, 400 = niemand da)
// Ereignisse: annaeherung {abstand_cm}, verweilt {dauer_s, naechster_cm, bewegt}
// Befehle:    zeige {werte: [8 Zahlen 0–1], farbe?}, animation {name}, helligkeit {prozent}

import { geraet, verlaufTage, verlaufSenden, zufall, rauschen, runden, stunde, wochenende, sauberBeenden } from '../sim-helfer.mjs';

const device = geraet(import.meta.url);

let anzeige = Array(8).fill(0.5);
let animation = 'ruhe';
let letzteAenderung = 0; // wann sich die Skulptur zuletzt bewegt hat

// ─── Besuch: jemand kommt näher, bleibt, geht ───────────────────────────────
// Bewegt sich die Skulptur gerade, bleiben Leute länger. Genau das soll eure
// Web-App später zeigen können.
function besuch(start, bewegt) {
  const naechster = zufall(50, 160);
  const bleiben = bewegt ? zufall(8, 40) : zufall(2, 14);
  const ende = start + (3 + bleiben + 3) * 1000;
  const abstand = (t) => {
    const s = (t - start) / 1000;
    if (s < 0 || t > ende) return 400;
    if (s < 3) return 400 - (400 - naechster) * (s / 3);
    if (s < 3 + bleiben) return naechster + rauschen(4);
    return naechster + (400 - naechster) * ((s - 3 - bleiben) / 3);
  };
  return { start, ende, abstand, naechster, bleiben, bewegt };
}

// ─── Auswertung auf dem Gerät ───────────────────────────────────────────────
let nah = false, nahSeit = 0, minimum = 400;
function erkennen(t, cm) {
  if (!nah && cm < 150) {
    nah = true; nahSeit = t; minimum = cm;
    device.event('annaeherung', { abstand_cm: Math.round(cm) }, t);
  } else if (nah) {
    minimum = Math.min(minimum, cm);
    if (cm > 200) { // Hysterese: erst bei mehr als 2 m gilt die Person als gegangen
      nah = false;
      const dauer = (t - nahSeit) / 1000;
      if (dauer >= 3) {
        device.event('verweilt', {
          dauer_s: Math.round(dauer),
          naechster_cm: Math.round(minimum),
          bewegt: t - letzteAenderung < 60_000 || animation !== 'ruhe',
        }, t);
      }
    }
  }
}

// ─── Befehle ────────────────────────────────────────────────────────────────
device.onCommand('zeige', async (payload) => {
  const werte = payload?.werte;
  if (!Array.isArray(werte) || werte.length !== 8 || !werte.every((v) => typeof v === 'number' && v >= 0 && v <= 1)) {
    throw new Error('werte: Liste mit 8 Zahlen von 0 bis 1');
  }
  anzeige = werte;
  letzteAenderung = Date.now();
  console.log('🗿 Zeige', werte.map((v) => '▁▂▃▄▅▆▇█'[Math.min(7, Math.floor(v * 8))]).join(''));
  return `8 Werte angezeigt${payload.farbe ? ` in ${payload.farbe}` : ''}`;
});

device.onCommand('animation', async (payload) => {
  const namen = ['ruhe', 'welle', 'puls'];
  if (!namen.includes(payload?.name)) throw new Error(`name: ${namen.join(', ')}`);
  animation = payload.name;
  letzteAenderung = Date.now();
  return `Animation ${animation}`;
});

device.onCommand('helligkeit', async (payload) => {
  const p = Number(payload?.prozent);
  if (!(p >= 0 && p <= 100)) throw new Error('prozent 0–100');
  return `Helligkeit ${p} %`;
});

// ─── Verlauf ────────────────────────────────────────────────────────────────
// Besuche während der Öffnungszeiten. Etwa jede dritte Stunde lief eine Animation.
let aktuell = null;
await verlaufSenden(device, verlaufTage(), 2000, (t) => {
  const offen = !wochenende(t) && stunde(t) >= 8 && stunde(t) < 18;
  if (!aktuell && offen && Math.random() < 1 / 300) {
    aktuell = besuch(t, Math.floor(t / 3_600_000) % 3 === 0);
    if (aktuell.bewegt) letzteAenderung = t;
  }
  const cm = aktuell ? aktuell.abstand(t) : 400;
  if (aktuell && t > aktuell.ende) aktuell = null;
  if (cm < 400 || Math.floor(t / 2000) % 30 === 0) device.reading('abstand_cm', Math.round(cm), t); // niemand da: nur jede Minute
  erkennen(t, cm);
});
letzteAenderung = 0;
aktuell = null;

// ─── Live ───────────────────────────────────────────────────────────────────
const timer = setInterval(() => {
  const t = Date.now();
  if (!aktuell && Math.random() < 1 / 15) {
    aktuell = besuch(t, t - letzteAenderung < 60_000 || animation !== 'ruhe');
    console.log(`👀 Jemand kommt (${aktuell.bewegt ? 'Skulptur bewegt sich' : 'Skulptur ruht'})`);
  }
  const cm = aktuell ? aktuell.abstand(t) : 400;
  if (aktuell && t > aktuell.ende) aktuell = null;
  device.reading('abstand_cm', Math.round(cm), t);
  erkennen(t, cm);
}, 2000);

device.start();
console.log('🗿 Daten-Skulptur-Simulator läuft. Beenden mit Ctrl+C.');
sauberBeenden(device, () => clearInterval(timer));
