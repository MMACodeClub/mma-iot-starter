<?php
declare(strict_types=1);
// GERÄT → SERVER: Messwerte und Ereignisse speichern.
// Header: X-Device-Key: mmad_…   Body: siehe docs/api.md
// Die Antwort enthält gleich die offenen Befehle: So braucht ein Gerät nur einen Request.
require_once __DIR__ . '/../../../app/iot.php';
require_once __DIR__ . '/../../../app/db.php';

allow_methods('POST');
$config = require __DIR__ . '/../../../app/load-config.php';
$input = read_json(65536);
$pdo = mma_connect($config);
$device = mma_require_device($pdo);
$now = mma_now_ms();

// ─── 1. Alles prüfen, bevor etwas gespeichert wird ──────────────────────────
// Ist ein Eintrag fehlerhaft, wird das ganze Paket abgelehnt. Die Fehlermeldung
// nennt die Stelle, z.B. «readings[3].value».

$batch = $input['batch'] ?? null;
if ($batch !== null && (!is_string($batch) || !preg_match('/^[A-Za-z0-9_.:-]{1,64}$/D', $batch))) {
    json_error(400, '«batch» muss ein Text mit 1–64 Zeichen sein (A–Z, a–z, 0–9, _ . : -).');
}

$readings = $input['readings'] ?? [];
if (!is_array($readings) || !array_is_list($readings) || count($readings) > 500) {
    json_error(400, '«readings» muss eine Liste mit höchstens 500 Einträgen sein.');
}
$events = $input['events'] ?? [];
if (!is_array($events) || !array_is_list($events) || count($events) > 100) {
    json_error(400, '«events» muss eine Liste mit höchstens 100 Einträgen sein.');
}

$readingRows = [];
foreach ($readings as $i => $reading) {
    $where = "readings[{$i}]";
    if (!is_array($reading)) json_error(400, "{$where} muss ein Objekt sein.");
    $metric = $reading['metric'] ?? null;
    if (!is_string($metric) || !preg_match(MMA_NAME_PATTERN, $metric)) {
        json_error(400, "{$where}.metric muss ein Name sein: klein, a–z, 0–9, _ und höchstens 32 Zeichen.");
    }
    $value = $reading['value'] ?? null;
    if (is_bool($value)) $value = $value ? 1 : 0; // true/false wird als 1/0 gespeichert
    if (!is_int($value) && !is_float($value)) json_error(400, "{$where}.value muss eine Zahl sein.");
    $readingRows[] = [$device['id'], $metric, (float) $value, mma_ms_to_datetime(mma_entry_time($reading, $now, $where))];
}

$eventRows = [];
foreach ($events as $i => $event) {
    $where = "events[{$i}]";
    if (!is_array($event)) json_error(400, "{$where} muss ein Objekt sein.");
    $type = $event['type'] ?? null;
    if (!is_string($type) || !preg_match(MMA_NAME_PATTERN, $type)) {
        json_error(400, "{$where}.type muss ein Name sein: klein, a–z, 0–9, _ und höchstens 32 Zeichen.");
    }
    $data = mma_encode_data($event['data'] ?? null, "{$where}.data");
    $eventRows[] = [$device['id'], $type, $data, mma_ms_to_datetime(mma_entry_time($event, $now, $where))];
}

// ─── 2. Speichern: alles oder nichts ────────────────────────────────────────

$pdo->beginTransaction();
$duplicate = false;
if ($batch !== null) {
    // Kennen wir diese Paket-ID schon, war der erste Versuch erfolgreich und nur
    // die Antwort ging verloren. Dann speichern wir nichts doppelt.
    $insert = $pdo->prepare('INSERT IGNORE INTO ingest_batches (device_id, batch_id, received_at) VALUES (?, ?, UTC_TIMESTAMP(3))');
    $insert->execute([$device['id'], $batch]);
    $duplicate = $insert->rowCount() === 0;
}
if (!$duplicate) {
    // Mehrere Zeilen pro INSERT: viel schneller als ein INSERT pro Messwert.
    foreach (array_chunk($readingRows, 100) as $chunk) {
        $sql = 'INSERT INTO readings (device_id, metric, value, measured_at) VALUES '
            . implode(', ', array_fill(0, count($chunk), '(?, ?, ?, ?)'));
        $pdo->prepare($sql)->execute(array_merge(...$chunk));
    }
    foreach (array_chunk($eventRows, 100) as $chunk) {
        $sql = 'INSERT INTO events (device_id, type, data, occurred_at) VALUES '
            . implode(', ', array_fill(0, count($chunk), '(?, ?, ?, ?)'));
        $pdo->prepare($sql)->execute(array_merge(...$chunk));
    }
}
$pdo->commit();

// Ab und zu alte Paket-IDs aufräumen (nach zwei Tagen schickt sie niemand mehr).
if (random_int(1, 50) === 1) {
    $pdo->prepare('DELETE FROM ingest_batches WHERE device_id = ? AND received_at < UTC_TIMESTAMP(3) - INTERVAL 2 DAY')
        ->execute([$device['id']]);
}

// ─── 3. Antworten, inkl. offener Befehle ────────────────────────────────────

json_out([
    'ok' => true,
    'duplicate' => $duplicate,
    'stored' => [
        'readings' => $duplicate ? 0 : count($readingRows),
        'events' => $duplicate ? 0 : count($eventRows),
    ],
    'commands' => mma_open_commands($pdo, $device['id']),
    'server_time' => $now,
], $duplicate ? 200 : 201);
