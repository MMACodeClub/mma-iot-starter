// script.js — das Dashboard. Vorlage fürs Web-Duo: erweitern, umbauen, zu eurem machen.
//
// Aufbau:
//   1. Helfer          API-Aufrufe, Formatierung, DOM bauen
//   2. Geräte          Liste, koppeln, Schlüssel anzeigen
//   3. Detail          Diagramme, Ereignisse, Befehle für das gewählte Gerät
//   4. Start           Login prüfen, alle 5 s aktualisieren
//
// Sicherheit: Daten vom Server immer mit textContent einsetzen, nie mit innerHTML.
// Gerätenamen und Ereignis-Details können von anderen Personen stammen.

import { lineChart } from './chart.js';

const API = 'api/';
const REFRESH_MS = 5000;
// Zeitraum in Sekunden → Grösse der Zeitfenster (bucket) in Sekunden. null = Rohwerte.
const RANGES = { 900: null, 3600: 30, 21600: 120, 86400: 600, 604800: 3600 };
const COMMAND_STATUS = {
  pending: 'wartet',
  delivered: 'abgeholt',
  done: 'erledigt',
  failed: 'fehlgeschlagen',
  expired: 'verfallen',
};

const state = { devices: [], selectedId: null, lastSeries: '', busy: false };
const $ = (selector) => document.querySelector(selector);

// ═══ 1. HELFER ═══════════════════════════════════════════════════════════════

// mmaAuth.fetch hängt den Login-Token an. fetch allein tut das nicht.
async function api(path, { method = 'GET', body } = {}) {
  const response = await mmaAuth.fetch(API + path, {
    signal: AbortSignal.timeout(10000),
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!state.active) throw new Error('Melde dich erneut an.');
  if (!response.ok) {
    if (response.status === 401) throw new Error('Dein Login ist abgelaufen. Melde dich ab und erneut an.');
    throw new Error(data?.error ?? `Die Anfrage ist fehlgeschlagen (${response.status}).`);
  }
  if (data === null) throw new Error('Das Backend liefert kein JSON. Läuft die Seite auf eurer HTTPS-Projektadresse?');
  return data;
}

// Kleines Werkzeug, um HTML-Elemente sicher zu bauen: Texte werden immer als Text eingesetzt.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

const timeFormat = new Intl.DateTimeFormat('de-CH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const number = (value) => value.toLocaleString('de-CH', { maximumFractionDigits: 2 });

function when(t) {
  return new Date(t).toDateString() === new Date().toDateString() ? timeFormat.format(t) : dayFormat.format(t);
}

function ago(t) {
  const seconds = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (seconds < 60) return `vor ${seconds} s`;
  if (seconds < 3600) return `vor ${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `vor ${Math.round(seconds / 3600)} h`;
  return dayFormat.format(t);
}

function showStatus(message, isError = false) {
  const status = $('#status');
  status.textContent = message;
  status.dataset.error = String(isError);
}

function remember(id) {
  try { localStorage.setItem('mma-iot-device', String(id ?? '')); } catch { /* privates Fenster: egal */ }
}

function remembered() {
  try { return Number(localStorage.getItem('mma-iot-device')) || null; } catch { return null; }
}

// ═══ 2. GERÄTE ═══════════════════════════════════════════════════════════════

async function loadDevices() {
  setDevices(await api('devices.php'));
}

function setDevices(devices) {
  state.devices = devices;
  if (!state.devices.some((device) => device.id === state.selectedId)) {
    // Zuletzt gewähltes Gerät, sonst eines, das gerade sendet, sonst eines mit Daten.
    const stored = remembered();
    const pick = state.devices.find((device) => device.id === stored)
      ?? state.devices.find((device) => device.online)
      ?? state.devices.find((device) => Object.keys(device.latest).length > 0)
      ?? state.devices[0];
    state.selectedId = pick?.id ?? null;
  }
  renderDevices();
}

function statusText(device) {
  const parts = [device.online ? 'online' : device.last_seen ? `zuletzt ${ago(device.last_seen)}` : 'noch nie verbunden'];
  if (!device.mine) parts.push('Teamgerät');
  if (device.demo) parts.push('öffentliche Demo');
  return parts.join(' · ');
}

function renderDevices() {
  $('#device-list').replaceChildren(...state.devices.map((device) => {
    const stats = Object.entries(device.latest).slice(0, 4).map(([metric, latest]) =>
      el('span', { className: 'stat' },
        el('span', { className: 'stat__label', textContent: metric }),
        el('span', { className: 'stat__value', textContent: number(latest.value) })));
    const button = el('button', {
      type: 'button',
      className: `device${device.id === state.selectedId ? ' is-selected' : ''}`,
    },
      el('span', { className: 'device__head' },
        el('span', { className: `dot${device.online ? ' dot--on' : ''}`, ariaHidden: 'true' }),
        el('strong', { textContent: device.name })),
      el('span', { className: 'meta', textContent: statusText(device) }),
      stats.length ? el('span', { className: 'stats' }, ...stats) : null);
    button.setAttribute('aria-pressed', String(device.id === state.selectedId));
    button.addEventListener('click', () => select(device.id).catch(e => showStatus(e.message, true)));
    return el('li', {}, button);
  }));
  $('#device-empty').hidden = state.devices.length > 0;
}

async function select(id) {
  $('#detail').hidden = true;
  state.selectedId = id;
  state.lastSeries = '';
  remember(id);
  renderDevices();
  await loadDetail();
}

function showKey(device, key) {
  const apiUrl = new URL(API, location.href).href;
  $('#key-device').textContent = device.name;
  $('#snippet-esp32').textContent = `#define MMA_API_URL "${apiUrl}"\n#define MMA_DEVICE_KEY "${key}"`;
  $('#snippet-json').textContent = JSON.stringify({ apiUrl, deviceKey: key }, null, 2);
  $('#key-panel').hidden = false;
  $('#key-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

$('#pair-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const { device, key } = await api('devices.php', { method: 'POST', body: { name: form.elements.name.value } });
    form.reset();
    showKey(device, key);
    await loadDevices();
    await select(device.id);
    showStatus(`«${device.name}» gekoppelt. Schlüssel jetzt ins Gerät kopieren.`);
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    button.disabled = false;
  }
});

$('#key-close').addEventListener('click', () => { $('#key-panel').hidden = true; });

document.querySelectorAll('[data-copy]').forEach((button) => {
  button.addEventListener('click', async () => {
    const text = document.getElementById(button.dataset.copy).textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Kopiert ✓';
      setTimeout(() => { button.textContent = 'Kopieren'; }, 1500);
    } catch {
      getSelection().selectAllChildren(document.getElementById(button.dataset.copy));
      showStatus('Text ist markiert: mit Ctrl+C bzw. ⌘+C kopieren.');
    }
  });
});

// ═══ 3. DETAIL ═══════════════════════════════════════════════════════════════

function selected() {
  return state.devices.find((device) => device.id === state.selectedId);
}

let sequence = 0;
async function loadDetail() {
  const call = ++sequence;
  const range = Number($('#range').value);
  const bucket = RANGES[range];
  const to = Date.now();
  const from = to - range * 1000;
  const id = state.selectedId;
  const query = new URLSearchParams({ from, to, limit: 20 });
  if (id) query.set('device', id);
  if (bucket) query.set('bucket', bucket);
  const data = await api('dashboard.php?' + query);
  if (call !== sequence || !state.active) return;
  setDevices(data.devices);
  const device = selected();
  $('#detail').hidden = !device;
  if (!device) return;
  if (id !== device.id) return loadDetail();
  $('#detail-title').textContent = device.name;
  $('#detail-meta').textContent = statusText(device) + (device.key_hint ? ' · ' + device.key_hint : '');
  $('#owner-actions').hidden = !device.mine;
  $('#detail-demo').checked = device.demo;
  $('#demo-link').hidden = !device.demo;
  $('#demo-link').href = 'demo.html?device=' + id;
  $('#members').replaceChildren(...data.members.map(member => {
    const button = el('button', { type: 'button', className: 'secondary small', textContent: member + ' entfernen' });
    button.onclick = () => updateDevice({ remove: member }).catch(e => showStatus(e.message, true));
    return button;
  }));
  renderCharts(data.readings, range);
  renderEvents(data.events);
  renderCommands(data.commands);
}

function renderCharts(readings, range) {
  // Nur neu zeichnen, wenn sich etwas geändert hat. Sonst flackert der Hover.
  const signature = JSON.stringify(readings.series);
  if (signature === state.lastSeries) return;
  state.lastSeries = signature;

  const series = Object.entries(readings.series);
  $('#charts-empty').hidden = series.length > 0;
  const time = (t) => (range > 86400 ? dayFormat.format(t) : timeFormat.format(t));
  const cards = series.map(([metric, points]) => {
    const last = points.at(-1);
    const current = readings.bucket ? last.avg : last.value;
    return el('figure', { className: 'chart-card' },
      el('figcaption', {},
        el('span', { textContent: metric }),
        el('strong', { textContent: number(current) })));
  });
  $('#charts').replaceChildren(...cards);
  // Erst jetzt kennen wir die Breite der Karten: Diagramm passend dazu zeichnen.
  cards.forEach((card, i) => {
    card.append(lineChart(series[i][1], {
      from: readings.from, to: readings.to, bucket: readings.bucket, width: card.clientWidth - 24, format: number, time,
    }));
  });
  if (readings.truncated) showStatus('Sehr viele Messwerte: Wählt einen längeren Zeitraum, dann werden sie zusammengefasst.');
}

function renderEvents(events) {
  $('#events-empty').hidden = events.length > 0;
  $('#events').replaceChildren(...events.map((event) => el('li', {},
    el('time', { dateTime: new Date(event.t).toISOString(), textContent: when(event.t) }),
    el('strong', { textContent: event.type }),
    event.data !== null ? el('code', { textContent: JSON.stringify(event.data) }) : null)));
}

function renderCommands(commands) {
  $('#commands').replaceChildren(...commands.slice(0, 10).map((command) => el('li', {},
    el('span', { className: 'commands__what' },
      el('strong', { textContent: command.name }),
      command.payload !== null ? el('code', { textContent: JSON.stringify(command.payload) }) : null),
    el('span', { className: `chip chip--${command.status}`, textContent: COMMAND_STATUS[command.status] ?? command.status }),
    el('span', { className: 'meta', textContent: `${command.sent_by} · ${ago(command.t)}${command.result ? ` · ${command.result}` : ''}` }))));
}

// Neue Fensterbreite → Diagramme beim nächsten Aktualisieren neu zeichnen.
let resizeTimer;
addEventListener('resize', () => {
  if (!state.active) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { state.lastSeries = ''; loadDetail().catch(() => {}); }, 300);
});

$('#range').addEventListener('change', () => { state.lastSeries = ''; loadDetail().catch((e) => showStatus(e.message, true)); });

$('#command-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  let payload = null;
  const raw = form.elements.payload.value.trim();
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      showStatus('Die Parameter sind kein gültiges JSON. Beispiel: {"an": true}', true);
      return;
    }
  }
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    await api('commands.php', { method: 'POST', body: { device: state.selectedId, name: form.elements.name.value, payload } });
    renderCommands(await api(`commands.php?device=${state.selectedId}`));
    showStatus('Befehl eingereiht. Das Gerät holt ihn beim nächsten Kontakt ab.');
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    button.disabled = false;
  }
});

async function updateDevice(changes) {
  const { device, key } = await api('devices.php', { method: 'PATCH', body: { id: state.selectedId, ...changes } });
  if (key) showKey(device, key);
  await loadDevices();
  await loadDetail();
}

$('#invite').onclick = () => {
  const id = prompt('MMA-ID der Person, die mitlesen und Befehle senden darf');
  if (id) updateDevice({ add: id.trim() }).catch(e => showStatus(e.message, true));
};

$('#detail-demo').onchange = async (event) => {
  const box = event.currentTarget;
  box.disabled = true;
  try {
    await updateDevice({ demo: box.checked });
    showStatus(box.checked ? 'Die Demo ist öffentlich.' : 'Die Demo ist ausgeschaltet.');
  } catch (error) {
    box.checked = !box.checked;
    showStatus(error.message, true);
  } finally {
    box.disabled = false;
  }
};

$('#detail-new-key').addEventListener('click', () => {
  if (!confirm('Neuen Schlüssel erzeugen? Der alte funktioniert danach sofort nicht mehr.')) return;
  updateDevice({ new_key: true }).catch((error) => showStatus(error.message, true));
});

$('#detail-delete').addEventListener('click', async () => {
  const device = selected();
  if (!confirm(`«${device.name}» mit allen Messwerten, Ereignissen und Befehlen löschen?`)) return;
  try {
    await api('devices.php', { method: 'DELETE', body: { id: device.id } });
    state.selectedId = null;
    await loadDevices();
    await loadDetail();
    showStatus(`«${device.name}» gelöscht.`);
  } catch (error) {
    showStatus(error.message, true);
  }
});

// ═══ 4. START ════════════════════════════════════════════════════════════════

let delay = REFRESH_MS;
async function refresh() {
  if (!state.active) return;
  try {
    if (document.hidden) return;
    await loadDetail();
    if (delay > REFRESH_MS) showStatus('Wieder verbunden.');
    delay = REFRESH_MS;
  } catch (error) {
    delay = Math.min(delay * 2, 60000);
    showStatus(error.message, true);
  } finally {
    if (state.active) setTimeout(refresh, delay);
  }
}

document.addEventListener('mma:user', event => {
  if (!event.detail && state.active) {
    state.active = false;
    sequence++;
    $('#app').hidden = true;
    $('#app').replaceChildren();
    showStatus('Abgemeldet. Lade die Seite zum Verbinden neu.');
  }
});

try {
  if (!window.mmaAuth) throw new Error('Login-Script fehlt. Lade die Seite nochmals.');
  const user = await mmaAuth.user();
  if (user) {
    state.active = true;
    state.selectedId = remembered();
    $('#app').hidden = false;
    showStatus('Aktualisiert sich alle fünf Sekunden.');
    await refresh();
  } else {
    showStatus('Melde dich an, um eure Geräte zu sehen.');
  }
} catch (error) {
  showStatus(error.message, true);
}
