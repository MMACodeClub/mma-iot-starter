<?php
// Öffentliche Leseseite. Keine Befehle, Ereignisse, Personen oder Schlüssel.
require_once __DIR__ . '/../../app/db.php';
require_once __DIR__ . '/../../app/dashboard.php';

allow_methods('GET');
$id = mma_device_id($_GET['device'] ?? null);
$pdo = mma_connect(require __DIR__ . '/../../app/load-config.php');
$query = $pdo->prepare('SELECT name FROM devices WHERE id = ? AND demo = 1');
$query->execute([$id]);
$name = $query->fetchColumn();
if ($name === false) json_error(404, 'Keine öffentliche Demo verfügbar.');
json_out(['name' => $name, 'readings' => reading_list($pdo, ['id' => $id], true)]);
