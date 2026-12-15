// sim-helfer.mjs — gemeinsame Werkzeuge für die Challenge-Simulatoren.

import { MmaDevice, loadConfig } from '../devices/node/mma-device.mjs';

/** Gerät aus device.config.json neben dem Simulator erzeugen. */
export function geraet(scriptUrl, optionen = {}) {
  return new MmaDevice({ ...loadConfig(scriptUrl), uploadIntervalMs: 10_000, maxBuffer: 50_000, ...optionen });
}

/** Liest «--verlauf 3» aus der Kommandozeile: so viele Tage Vergangenheit erzeugen (0 = keine). */
export function verlaufTage() {
  const i = process.argv.indexOf('--verlauf');
  if (i < 0) return 0;
  const tage = Number(process.argv[i + 1]);
  if (!(tage > 0 && tage <= 6)) throw new Error('--verlauf erwartet eine Zahl von 1 bis 6 (Tage).');
  return tage;
}

/**
 * Erzeugt Vergangenheit: ruft erzeugen(t, ende) für jeden Zeitpunkt von vor «tage» Tagen bis jetzt auf
 * und sendet zwischendurch. Damit hat das Web-Duo ab Tag 1 Daten für Tagesverläufe und Prognosen.
 * Zeitstempel nach «ende» (= jetzt) darf erzeugen() nicht verwenden: Der Server lehnt Zukunft ab.
 */
export async function verlaufSenden(device, tage, schrittMs, erzeugen) {
  if (!tage) return;
  const ende = Date.now();
  console.log(`⏪ Erzeuge ${tage} ${tage === 1 ? 'Tag' : 'Tage'} Verlauf …`);
  device.pauseCommands(); // Befehle erst live ausführen, sonst mischen sie sich in die Vergangenheit
  for (let t = ende - tage * 86_400_000 + 60_000; t < ende; t += schrittMs) {
    erzeugen(t, ende);
    if (device.buffered >= 2000) await device.flush();
  }
  await device.flush();
  device.pauseCommands(false);
  console.log('⏪ Verlauf gesendet.\n');
}

/** Zufallszahl zwischen a und b. */
export const zufall = (a, b) => a + Math.random() * (b - a);

/** Normalverteiltes Rauschen (Box-Muller), z.B. für Sensorrauschen. */
export function rauschen(sigma = 1) {
  return sigma * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

/** Lokale Stunde als Kommazahl, z.B. 13.5 für 13:30. */
export const stunde = (t) => { const d = new Date(t); return d.getHours() + d.getMinutes() / 60; };

/** Wochenende? */
export const wochenende = (t) => [0, 6].includes(new Date(t).getDay());

/** Rundet auf n Nachkommastellen. */
export const runden = (wert, n = 1) => Number(wert.toFixed(n));

/** Beim Beenden mit Ctrl+C noch alles senden. aufraeumen() stoppt eure Timer. */
export function sauberBeenden(device, aufraeumen = () => {}) {
  process.on('SIGINT', async () => {
    aufraeumen();
    device.stop();
    await device.flush();
    process.exit(0);
  });
}
