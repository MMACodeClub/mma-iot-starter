// Testet die echten PHP-Endpunkte gegen eine isolierte MySQL-Instanz.
// Voraussetzungen: Docker, PHP >=8.1 mit curl/pdo_mysql, OpenSSL, Node >=22.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import net from 'node:net';
const root = path.resolve(import.meta.dirname, '..');
const origin = 'https://project.example.test';
const lea = { id: 'u_aaaaaaaaaaaaaaaa', name: 'Lea', email: 'lea@example.test', klasse: 'Test' };
const sam = { ...lea, id: 'u_bbbbbbbbbbbbbbbb', name: 'Sam' };
const tokenA = 'test_token_lea_abcdefghijkl';
const tokenB = 'test_token_sam_abcdefghijkl';
const foreign = 'test_token_foreign_abcdefgh';
const invalid = 'test_token_invalid_abcdefgh';
const broken = 'test_token_broken_abcdefghi';
const down = 'test_token_down_abcdefghijk';
function run(command, args, input) {
  const result = spawnSync(command, args, { encoding: 'utf8', input, timeout: 30000 });
  if (result.status !== 0) throw new Error(`${command} failed: ${result.stderr || result.error}`);
  return result.stdout.trim();
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function availablePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test('Dashboard, Geräte, Team und Demo', { timeout: 120000 }, async (t) => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'mma-starter-integration-'));
  const container = 'mma-starter-test-' + process.pid;
  let php;
  let auth;
  t.after(async () => {
    if (php) { try { process.kill(-php.pid, 'SIGTERM'); } catch (_) {} }
    auth?.closeAllConnections();
    if (auth) await new Promise((resolve) => auth.close(resolve));
    spawnSync('docker', ['rm', '-f', '-v', container], { stdio: 'ignore' });
    await fs.rm(temp, { recursive: true, force: true });
  });
  run('docker', ['run', '-d', '--rm', '--name', container, '--tmpfs', '/var/lib/mysql:rw,size=1073741824', '--tmpfs', '/tmp:rw,size=134217728', '-e', 'MYSQL_ALLOW_EMPTY_PASSWORD=yes', '-e', 'MYSQL_DATABASE=mma_test', '-p', '127.0.0.1::3306', process.env.MMA_TEST_MYSQL_IMAGE || 'mysql:8.4.13']);
  let ready = false;
  for (let i = 0; i < 100; i++) {
    const result = spawnSync('docker', ['exec', container, 'mysql', '-h', '127.0.0.1', '-u', 'root', 'mma_test', '-e', 'SELECT 1'], { stdio: 'ignore' });
    if (result.status === 0) { ready = true; break; }
    await sleep(300);
  }
  assert.ok(ready, 'isolated MySQL starts');
  const port = Number(run('docker', ['port', container, '3306/tcp']).split(':').at(-1));
  const sql = (query) => run('docker', ['exec', '-i', container, 'mysql', '-u', 'root', '--batch', '--skip-column-names', 'mma_test'], query);
  sql(await fs.readFile(path.join(root, 'schema.sql'), 'utf8'));
  await fs.cp(path.join(root, 'app'), path.join(temp, 'app'), { recursive: true });
  await fs.cp(path.join(root, 'public'), path.join(temp, 'public'), { recursive: true });
  run('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(temp, 'ca-key.pem'), '-out', path.join(temp, 'ca.pem'), '-days', '1', '-subj', '/CN=MMA Test Root', '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign']);
  run('openssl', ['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(temp, 'key.pem'), '-out', path.join(temp, 'server.csr'), '-subj', '/CN=localhost']);
  await fs.writeFile(path.join(temp, 'extensions.cnf'), 'subjectAltName=DNS:localhost\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n');
  run('openssl', ['x509', '-req', '-in', path.join(temp, 'server.csr'), '-CA', path.join(temp, 'ca.pem'), '-CAkey', path.join(temp, 'ca-key.pem'), '-CAcreateserial', '-out', path.join(temp, 'cert.pem'), '-days', '1', '-extfile', path.join(temp, 'extensions.cnf')]);
  run('openssl', ['verify', '-CAfile', path.join(temp, 'ca.pem'), path.join(temp, 'cert.pem')]);
  let authCalls = 0;
  auth = https.createServer({ key: await fs.readFile(path.join(temp, 'key.pem')), cert: await fs.readFile(path.join(temp, 'cert.pem')) }, (req, res) => {
    authCalls++;
    if (req.url === '/healthz') { res.end(JSON.stringify({ ok: true })); return; }
    const token = req.headers.authorization?.replace('Bearer ', '');
    let status = 200;
    let data = { user: { ...(token === tokenB ? sam : lea) }, origin };
    if (token === foreign) data.origin = 'https://other.example.test';
    if (token === invalid) { status = 401; data = { error: 'expired' }; }
    if (token === broken) data.user.id = []; // invalid structure
    if (token === down) { res.destroy(); return; }
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  });
  await new Promise((resolve) => auth.listen(0, resolve));
  const config = { auth_url: 'https://localhost:' + auth.address().port, app_origin: origin, db_host: '127.0.0.1;port=' + port, db_name: 'mma_test', db_user: 'root', db_password: '' };
  const writeConfig = async (values = config) => {
    // Only synthetic, container-local credentials; never reads a real config.php.
    const json = JSON.stringify(JSON.stringify(values));
    await fs.writeFile(path.join(temp, 'config.php'), `<?php return json_decode(${json}, true);`);
  };
  await writeConfig();
  const phpPort = await availablePort();
  php = spawn('php', ['-d', 'curl.cainfo=' + path.join(temp, 'ca.pem'), '-d', 'openssl.cafile=' + path.join(temp, 'ca.pem'), '-S', '127.0.0.1:' + phpPort, '-t', path.join(temp, 'public')], { env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4' }, stdio: 'ignore', detached: true });
  const base = 'http://127.0.0.1:' + phpPort;
  const call = async (path, token, method = 'GET', body, expected = 200) => {
    const headers = {};
    if (token?.startsWith('mmad_')) headers['X-Device-Key'] = token;
    else if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + '/api/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await response.json();
    assert.equal(response.status, expected, path + ' ' + (data.error || response.status));
    return data;
  };
  for (let i = 0; i < 50; i++) {
    try { await fetch(base); break; } catch (_) { await sleep(100); }
  }
  const check = async () => (await fetch(base + '/api/check.php')).json();
  assert.deepEqual(await check(), {});
  await fs.rename(path.join(temp, 'config.php'), path.join(temp, 'saved.php'));
  assert.equal((await check()).config, false);
  await writeConfig({ ...config, setup: true, db_password: 'DEIN_DATENBANKPASSWORT' });
  assert.equal((await check()).config, false);
  sql("CREATE USER 'checkuser'@'%' IDENTIFIED BY 'synthetic-only'; GRANT SELECT ON mma_test.* TO 'checkuser'@'%';");
  await writeConfig({ ...config, setup: true, db_user: 'checkuser', db_password: 'synthetic-only' });
  const report = await check();
  assert.ok(Object.values(report).every(value => typeof value === 'boolean'));
  for (const key of ['files', 'config', 'extensions', 'auth', 'db', 'tables']) assert.equal(report[key], true, key);
  assert.equal(report.origin, false); // Local HTTP must not pass as production.
  await writeConfig();
  await call('dashboard.php', null, 'GET', null, 401);
  await call('devices.php', foreign, 'GET', null, 403);
  await call('devices.php', down, 'GET', null, 502);
  const { device, key } = await call('devices.php', tokenA, 'POST', { name: 'Raum' }, 201);
  const { id } = device;
  const demo = 'demo.php?device=' + id;
  const dash = 'dashboard.php?device=' + id + '&bucket=30&limit=20';
  await call(demo, null, 'GET', null, 404);
  await call('readings.php?device=' + id, tokenB, 'GET', null, 404);
  assert.deepEqual((await call(dash, tokenB)).devices, []);
  const patch = (changes, token = tokenA, status = 200) => call('devices.php', token, 'PATCH', { id, ...changes }, status);
  await patch({ add: sam.id });
  await patch({ demo: true }, tokenB, 403);
  const cmd = await call('commands.php', tokenB, 'POST', { device: id, name: 'ping' }, 201);
  const batch = { batch: 'one', readings: [{ metric: 'co2', value: 550 }] };
  const send = (expected) => call('device/ingest.php', key, 'POST', batch, expected);
  assert.equal((await send(201)).commands[0].id, cmd.id);
  assert.equal((await send(200)).duplicate, true);
  await call('device/commands.php', key, 'POST', { id: cmd.id, result: 'pong' });
  const { MmaDevice } = await import('../devices/node/mma-device.mjs');
  const sensor = new MmaDevice({ apiUrl: base + '/api/', deviceKey: key });
  sensor.reading('temperatur', 22);
  sensor.event('start', { test: true });
  await sensor.flush();
  const before = authCalls;
  const team = await call(dash, tokenB);
  assert.equal(authCalls - before, 1);
  assert.equal(team.commands[0].status, 'done');
  assert.equal(team.events[0].type, 'start');
  assert.equal(team.readings.series.temperatur[0].avg, 22);
  assert.equal(team.devices[0].key_hint, null);
  await patch({ demo: true });
  const guest = await call(demo);
  assert.deepEqual(Object.keys(guest), ['name', 'readings']);
  assert.equal(guest.readings.series.co2[0].avg, 550);
  await call(demo, null, 'POST', {}, 405);
  await call('commands.php', null, 'POST', { device: id, name: 'ping' }, 401);
  await patch({ remove: sam.id });
  await call('commands.php', tokenB, 'POST', { device: id, name: 'ping' }, 404);
  await patch({ demo: false, new_key: true });
  await send(401);
  await call(demo, null, 'GET', null, 404);
  await call('devices.php', tokenA, 'DELETE', { id });
  assert.equal(sql('SELECT COUNT(*) FROM readings'), '0');
});
