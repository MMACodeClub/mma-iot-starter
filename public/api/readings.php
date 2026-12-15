<?php
declare(strict_types=1);
// WEB-APP: Messwerte eines Geräts als Zeitreihen.
// GET ?device=3                         letzte Stunde, alle Messgrössen, Rohwerte
//     &metric=co2                       nur eine Messgrösse
//     &from=…&to=…                      Zeitraum als Unix-Zeit in ms
//     &bucket=60                        Werte in 60-Sekunden-Fenster zusammenfassen (avg, min, max, n)
// Antwort: {"series": {"co2": [{"t": …, "value": …}, …]}, …}
require_once __DIR__ . '/../../app/auth.php';
require_once __DIR__ . '/../../app/db.php';
require_once __DIR__ . '/../../app/dashboard.php';

allow_methods('GET');
$config = require __DIR__ . '/../../app/load-config.php';
$user = mma_require_user($config);
$pdo = mma_db($config, $user);

$device = mma_find_device($pdo, $user, mma_device_id($_GET['device'] ?? null));
json_out(reading_list($pdo, $device));
