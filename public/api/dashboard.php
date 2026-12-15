<?php
// Eine Identitätsprüfung für die ganze Bildschirmansicht.
require_once __DIR__ . '/../../app/auth.php';
require_once __DIR__ . '/../../app/db.php';
require_once __DIR__ . '/../../app/dashboard.php';

allow_methods('GET');
$config = require __DIR__ . '/../../app/load-config.php';
$user = mma_require_user($config);
$pdo = mma_db($config, $user);
$devices = device_list($pdo, $user);
$data = ['devices' => $devices, 'members' => []];
$id = query_int('device', null, 1, 4294967295);
foreach ($devices as $device) {
    if ($device['id'] !== $id) continue;
    $data['readings'] = reading_list($pdo, $device);
    $data['events'] = event_list($pdo, $device);
    $data['commands'] = command_list($pdo, $id);
    if ($device['mine']) {
        $team = $pdo->prepare('SELECT user_id FROM device_members WHERE device_id = ?');
        $team->execute([$id]);
        $data['members'] = $team->fetchAll(PDO::FETCH_COLUMN);
    }
}
json_out($data);
