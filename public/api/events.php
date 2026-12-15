<?php
declare(strict_types=1);
// WEB-APP: Ereignisse eines Geräts, neueste zuerst.
// GET ?device=3                letzte 24 Stunden, höchstens 50
//     &type=tuer_offen         nur ein Ereignistyp
//     &from=…&to=…&limit=200   Zeitraum (Unix-Zeit in ms) und Anzahl (max. 500)
require_once __DIR__ . '/../../app/auth.php';
require_once __DIR__ . '/../../app/db.php';
require_once __DIR__ . '/../../app/dashboard.php';

allow_methods('GET');
$config = require __DIR__ . '/../../app/load-config.php';
$user = mma_require_user($config);
$pdo = mma_db($config, $user);

$device = mma_find_device($pdo, $user, mma_device_id($_GET['device'] ?? null));
json_out(event_list($pdo, $device));
