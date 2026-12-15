<?php
declare(strict_types=1);
// GERÄT ↔ SERVER: Befehle abholen und quittieren.
// GET:  offene Befehle holen (wenn das Gerät schneller reagieren soll als es Daten sendet)
// POST: Befehl quittieren  {"id": 12, "ok": true, "result": "LED an"}
require_once __DIR__ . '/../../../app/iot.php';
require_once __DIR__ . '/../../../app/db.php';

$method = allow_methods('GET', 'POST');
$config = require __DIR__ . '/../../../app/load-config.php';
$input = $method === 'POST' ? read_json() : [];
$pdo = mma_connect($config);
$device = mma_require_device($pdo);

if ($method === 'GET') {
    json_out(['commands' => mma_open_commands($pdo, $device['id']), 'server_time' => mma_now_ms()]);
}

$id = $input['id'] ?? null;
if (!is_int($id) || $id < 1) json_error(400, '«id» muss die Nummer des Befehls sein.');
$ok = $input['ok'] ?? true;
if (!is_bool($ok)) json_error(400, '«ok» muss true oder false sein.');
$result = $input['result'] ?? null;
if ($result !== null) {
    if (!is_string($result)) $result = json_encode($result, JSON_UNESCAPED_UNICODE);
    $result = mb_substr($result, 0, 255);
}

$update = $pdo->prepare("UPDATE commands SET status = ?, result = ?, done_at = UTC_TIMESTAMP(3)
    WHERE id = ? AND device_id = ? AND status IN ('pending', 'delivered', 'expired')");
$update->execute([$ok ? 'done' : 'failed', $result, $id, $device['id']]);

if ($update->rowCount() === 0) {
    // Schon quittiert? Dann ist alles gut: Quittungen dürfen doppelt ankommen.
    $check = $pdo->prepare('SELECT status FROM commands WHERE id = ? AND device_id = ?');
    $check->execute([$id, $device['id']]);
    if (!$check->fetch()) json_error(404, 'Diesen Befehl gibt es für dieses Gerät nicht.');
}
json_out(['ok' => true]);
