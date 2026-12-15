<?php
declare(strict_types=1);
// WEB-APP: Geräte verwalten.
// GET                                   meine und geteilte Geräte inkl. letzter Messwerte
// POST   {"name": "Hangboard"}          neues Gerät koppeln → Antwort enthält den Schlüssel (nur jetzt!)
// PATCH  {"id": 3, "add": "u_…"} oder {"id": 3, "remove": "u_…"}
// PATCH  {"id": 3, "name"?, "demo"?, "new_key"?: true}   ändern (nur eigene Geräte)
// DELETE {"id": 3}                      Gerät samt allen Daten löschen (nur eigene Geräte)
require_once __DIR__ . '/../../app/auth.php';
require_once __DIR__ . '/../../app/db.php';
require_once __DIR__ . '/../../app/dashboard.php';

$method = allow_methods('GET', 'POST', 'PATCH', 'DELETE');
$config = require __DIR__ . '/../../app/load-config.php';
$user = mma_require_user($config);
$input = $method === 'GET' ? [] : read_json();
$pdo = mma_db($config, $user);

function device_name(mixed $raw): string
{
    $name = is_string($raw) ? trim($raw) : '';
    $length = preg_match_all('/./us', $name);
    if ($name === '' || $length === false || $length > 60) json_error(400, 'Bitte gib dem Gerät einen Namen mit 1–60 Zeichen.');
    return $name;
}

if ($method === 'GET') {
    json_out(device_list($pdo, $user));
}

if ($method === 'POST') {
    $name = device_name($input['name'] ?? null);
    $count = $pdo->prepare('SELECT COUNT(*) FROM devices WHERE user_id = ?');
    $count->execute([$user['id']]);
    if ((int) $count->fetchColumn() >= MMA_MAX_DEVICES_PER_USER) {
        json_error(409, 'Du hast schon ' . MMA_MAX_DEVICES_PER_USER . ' Geräte. Lösche zuerst eines, das du nicht mehr brauchst.');
    }
    $key = mma_new_device_key();
    $pdo->prepare('INSERT INTO devices (user_id, name, key_hash, key_hint, created_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3))')
        ->execute([$user['id'], $name, mma_key_hash($key), mma_key_hint($key)]);
    $device = device_list($pdo, $user, (int) $pdo->lastInsertId())[0];
    // Den Schlüssel gibt es nur in dieser Antwort. Gespeichert wird nur sein Hash.
    json_out(['device' => $device, 'key' => $key], 201);
}

$device = mma_find_device($pdo, $user, mma_device_id($input['id'] ?? null), 'owner');

if ($method === 'DELETE') {
    // Messwerte, Ereignisse und Befehle verschwinden dank ON DELETE CASCADE mit.
    $pdo->prepare('DELETE FROM devices WHERE id = ?')->execute([$device['id']]);
    json_out(['ok' => true]);
}

// Teammitglieder melden sich zuerst einmal in dieser App an.
if (isset($input['add']) || isset($input['remove'])) {
    $member = $input['add'] ?? $input['remove'];
    if (!is_string($member) || !preg_match('/^u_[abcdefghjkmnpqrstuvwxyz23456789]{16}$/D', $member)
        || $member === $user['id']) json_error(400, 'Gib die MMA-ID einer anderen Person ein.');
    if (isset($input['add'])) {
        $known = $pdo->prepare('SELECT id FROM users WHERE id = ?');
        $known->execute([$member]);
        if (!$known->fetch()) json_error(404, 'Die Person muss sich zuerst hier anmelden.');
        $sql = 'INSERT INTO device_members (device_id, user_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE user_id = user_id';
    } else {
        $sql = 'DELETE FROM device_members WHERE device_id = ? AND user_id = ?';
    }
    $pdo->prepare($sql)->execute([$device['id'], $member]);
}

// PATCH
$key = null;
if (array_key_exists('name', $input)) {
    $pdo->prepare('UPDATE devices SET name = ? WHERE id = ?')->execute([device_name($input['name']), $device['id']]);
}
if (array_key_exists('demo', $input)) {
    if (!is_bool($input['demo'])) json_error(400, '«demo» muss true oder false sein.');
    $pdo->prepare('UPDATE devices SET demo = ? WHERE id = ?')->execute([(int) $input['demo'], $device['id']]);
}
if (($input['new_key'] ?? false) === true) {
    // Neuer Schlüssel, z.B. wenn der alte in einem öffentlichen Repo gelandet ist.
    // Ab sofort funktioniert nur noch der neue.
    $key = mma_new_device_key();
    $pdo->prepare('UPDATE devices SET key_hash = ?, key_hint = ? WHERE id = ?')
        ->execute([mma_key_hash($key), mma_key_hint($key), $device['id']]);
}
json_out(['device' => device_list($pdo, $user, $device['id'])[0], 'key' => $key]);
