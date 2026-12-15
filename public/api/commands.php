<?php
declare(strict_types=1);
// WEB-APP: Befehle an ein Gerät senden (Rückkanal).
// GET  ?device=3                                         letzte 30 Befehle mit Status
// POST {"device": 3, "name": "led", "payload": {"an": true}}   neuen Befehl einreihen
// Das Gerät holt Befehle beim nächsten Senden ab und quittiert sie.
require_once __DIR__ . '/../../app/auth.php';
require_once __DIR__ . '/../../app/db.php';
require_once __DIR__ . '/../../app/dashboard.php';

$method = allow_methods('GET', 'POST');
$config = require __DIR__ . '/../../app/load-config.php';
$user = mma_require_user($config);
$input = $method === 'POST' ? read_json() : [];
$pdo = mma_db($config, $user);

if ($method === 'GET') {
    $device = mma_find_device($pdo, $user, mma_device_id($_GET['device'] ?? null));
    json_out(command_list($pdo, $device['id']));
}

$device = mma_find_device($pdo, $user, mma_device_id($input['device'] ?? null), 'command');
$name = $input['name'] ?? null;
if (!is_string($name) || !preg_match(MMA_NAME_PATTERN, $name)) {
    json_error(400, '«name» muss ein Befehlsname sein: klein, a–z, 0–9, _ und höchstens 32 Zeichen.');
}
$payload = mma_encode_data($input['payload'] ?? null, '«payload»');

// Schutz vor Endlos-Klicks: höchstens 50 offene Befehle pro Gerät.
mma_expire_commands($pdo, $device['id']);
$open = $pdo->prepare("SELECT COUNT(*) FROM commands WHERE device_id = ? AND status IN ('pending', 'delivered')");
$open->execute([$device['id']]);
if ((int) $open->fetchColumn() >= 50) {
    json_error(429, 'Das Gerät hat schon 50 offene Befehle. Ist es online?');
}

$pdo->prepare('INSERT INTO commands (device_id, user_id, name, payload, created_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3))')
    ->execute([$device['id'], $user['id'], $name, $payload]);
json_out(command_list($pdo, $device['id'], (int) $pdo->lastInsertId())[0], 201);
