// Künstliche Daten, nur bis zum Neuladen der Seite.
const mode = new URLSearchParams(location.search).get('test') || 'lea';
const user = mode === 'out' ? null : {
  id: mode === 'sam' ? 'u_bbbbbbbbbbbbbbbb' : 'u_aaaaaaaaaaaaaaaa',
  name: mode === 'sam' ? 'Sam' : 'Lea',
};
const preview = document.createElement('aside');
preview.style.cssText = 'background:#f8b900;color:#191919;padding:.8rem;text-align:center';
preview.innerHTML = '<strong>Lokale Vorschau · Beispieldaten</strong> &nbsp; <a href="?test=lea">Lea</a> · <a href="?test=sam">Sam</a> · <a href="?test=empty">Leer</a> · <a href="?test=error">Fehler</a> · <a href="?test=out">Abmelden</a>';
document.body.prepend(preview);
document.querySelectorAll('[data-mma-show]').forEach(el => el.hidden = (el.dataset.mmaShow === 'in') !== Boolean(user));
document.querySelectorAll('[data-mma]').forEach(el => el.textContent = user?.[el.dataset.mma] || '');
document.querySelector('[data-mma-login]').onclick = () => location.search = '?test=lea';
document.querySelector('[data-mma-logout]').onclick = () => location.search = '?test=out';
window.mmaAuth = {
  user: async () => user,
  async fetch(path, options = {}) {
    await new Promise(resolve => setTimeout(resolve, 200));
    if (!user) return Response.json({}, { status: 401 });
    if (mode === 'error') return Response.json({ error: 'Simulierter Verbindungsfehler' }, { status: 503 });
    return Response.json(simulate(path.split('?')[0], options.method, JSON.parse(options.body || '{}')));
  },
};

function room(name) {
  return { id: Date.now(), name, mine: mode !== 'sam', online: true, demo: false, latest: { co2: { value: 630, t: Date.now() } } };
}
let devices = mode === 'empty' ? [] : [room('Lernraum')];
const commands = [];
const members = [];
function simulate(path, method, body) {
  if (path === 'api/devices.php') {
    if (method === 'DELETE') devices = devices.filter(d => d.id !== body.id);
    if (method === 'POST') devices.push(room(body.name));
    if (method === 'GET' || method === 'DELETE') return devices;
    const device = devices.find(d => d.id === body.id) || devices.at(-1);
    if ('demo' in body) device.demo = body.demo;
    if (body.add) members.push(body.add);
    if (body.remove) members.splice(members.indexOf(body.remove), 1);
    return { device, key: body.new_key || method === 'POST' ? 'NUR-VORSCHAU' : null };
  }
  if (path === 'api/commands.php') {
    if (method === 'POST') commands.unshift({ ...body, status: 'done', sent_by: user.name, t: Date.now() });
    return commands;
  }
  const to = Date.now();
  const from = to - Number(document.querySelector('#range').value) * 1000;
  const co2 = Array.from({ length: 31 }, (_, i) => ({ t: from + (to - from) * i / 30, value: 630 + Math.round(80 * Math.sin(i * Math.PI / 10)) }));
  return { devices, members, readings: { from, to, series: { co2 } }, commands, events: [{ type: 'start', t: from, data: null }] };
}
