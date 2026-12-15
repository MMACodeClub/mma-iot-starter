<?php
declare(strict_types=1);
require_once __DIR__ . '/iot.php';

// Geräte so aufbereiten, wie die Web-App sie braucht.
function device_list(PDO $pdo, array $user, ?int $onlyId = null): array
{
    $sql = 'SELECT d.id, d.name, d.demo, d.user_id, d.key_hint, '
        . sql_ms('d.created_at') . ' AS created, ' . sql_ms('d.last_seen_at') . ' AS last_seen
        FROM devices d LEFT JOIN device_members m ON m.device_id = d.id AND m.user_id = ?
        WHERE (d.user_id = ? OR m.user_id IS NOT NULL)' . ($onlyId ? ' AND d.id = ?' : '') . '
        ORDER BY d.user_id = ? DESC, d.name';
    $query = $pdo->prepare($sql);
    $query->execute($onlyId ? [$user['id'], $user['id'], $onlyId, $user['id']] : [$user['id'], $user['id'], $user['id']]);
    $rows = $query->fetchAll();
    if (!$rows) return [];

    // Letzter Wert pro Gerät und Messgrösse.
    $ids = array_map(static fn (array $row): int => (int) $row['id'], $rows);
    $marks = implode(', ', array_fill(0, count($ids), '?'));
    $latest = $pdo->prepare('SELECT r.device_id, r.metric, r.value, ' . sql_ms('r.measured_at') . " AS t
        FROM readings r JOIN (
            SELECT device_id, metric, MAX(measured_at) AS newest FROM readings
            WHERE device_id IN ({$marks}) GROUP BY device_id, metric
        ) x ON x.device_id = r.device_id AND x.metric = r.metric AND x.newest = r.measured_at");
    $latest->execute($ids);
    $values = [];
    foreach ($latest->fetchAll() as $row) {
        $values[(int) $row['device_id']][$row['metric']] = ['value' => (float) $row['value'], 't' => (int) $row['t']];
    }

    $now = mma_now_ms();
    return array_map(static function (array $row) use ($user, $values, $now): array {
        $mine = $row['user_id'] === $user['id'];
        $lastSeen = $row['last_seen'] === null ? null : (int) $row['last_seen'];
        return [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'demo' => $mine && (bool) $row['demo'],
            'mine' => $mine,
            'key_hint' => $mine ? $row['key_hint'] : null,
            'created' => (int) $row['created'],
            'last_seen' => $lastSeen,
            'online' => $lastSeen !== null && $now - $lastSeen < MMA_ONLINE_SECONDS * 1000,
            'latest' => (object) ($values[(int) $row['id']] ?? []),
        ];
    }, $rows);
}

function command_list(PDO $pdo, int $deviceId, ?int $onlyId = null): array
{
    mma_expire_commands($pdo, $deviceId);
    $query = $pdo->prepare('SELECT c.id, c.name, c.payload, c.status, c.result, c.user_id AS sent_by, '
        . sql_ms('c.created_at') . ' AS t, ' . sql_ms('c.delivered_at') . ' AS delivered_t, '
        . sql_ms('c.done_at') . ' AS done_t
        FROM commands c
        WHERE c.device_id = ?' . ($onlyId ? ' AND c.id = ?' : '') . ' ORDER BY c.id DESC LIMIT 30');
    $query->execute($onlyId ? [$deviceId, $onlyId] : [$deviceId]);
    return array_map(static fn (array $row): array => [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'payload' => mma_decode_data($row['payload']),
        'status' => $row['status'],
        'result' => $row['result'],
        'sent_by' => $row['sent_by'],
        't' => (int) $row['t'],
        'delivered_t' => $row['delivered_t'] === null ? null : (int) $row['delivered_t'],
        'done_t' => $row['done_t'] === null ? null : (int) $row['done_t'],
    ], $query->fetchAll());
}

function reading_list(PDO $pdo, array $device, bool $demo = false): array
{
    $metric = $demo ? null : query_name('metric');
    $now = mma_now_ms();
    $to = $demo ? $now : query_int('to', $now, 0, $now + 86400000);
    $from = $demo ? $now - 3600000 : query_int('from', $to - 3600000, 0, $to);
    if ($to - $from > 31 * 86400000) json_error(400, 'Der Zeitraum darf höchstens 31 Tage lang sein.');
    $bucket = $demo ? 30 : query_int('bucket', null, 1, 86400);

    $limit = 5000;
    $params = [$device['id'], mma_ms_to_datetime($from), mma_ms_to_datetime($to)];
    $filter = 'device_id = ? AND measured_at BETWEEN ? AND ?';
    if ($metric !== null) {
        $filter .= ' AND metric = ?';
        $params[] = $metric;
    }

    if ($bucket === null) {
        // Rohwerte: die neuesten zuerst holen, damit bei zu vielen Werten das Aktuelle sichtbar bleibt.
        $query = $pdo->prepare('SELECT metric, ' . sql_ms('measured_at') . " AS t, value
            FROM readings WHERE {$filter} ORDER BY measured_at DESC LIMIT {$limit}");
        $query->execute($params);
        $rows = array_reverse($query->fetchAll());
    } else {
        // Zeitfenster: FLOOR(Sekunden / Fenstergrösse) ergibt für alle Werte im selben Fenster dieselbe Zahl.
        // Danach fasst GROUP BY sie zusammen. Das ist der Kern jeder Zeitreihen-Auswertung.
        $query = $pdo->prepare("SELECT metric,
                CAST(FLOOR(UNIX_TIMESTAMP(measured_at) / {$bucket}) * {$bucket} * 1000 AS SIGNED) AS t,
                AVG(value) AS avg, MIN(value) AS min, MAX(value) AS max, COUNT(*) AS n
            FROM readings WHERE {$filter}
            GROUP BY metric, t ORDER BY metric, t LIMIT {$limit}");
        $query->execute($params);
        $rows = $query->fetchAll();
    }

    $series = [];
    foreach ($rows as $row) {
        $point = ['t' => (int) $row['t']];
        if ($bucket === null) {
            $point['value'] = (float) $row['value'];
        } else {
            $point += ['avg' => (float) $row['avg'], 'min' => (float) $row['min'], 'max' => (float) $row['max'], 'n' => (int) $row['n']];
        }
        $series[$row['metric']][] = $point;
    }

    return [
        'device' => $device['id'],
        'from' => $from,
        'to' => $to,
        'bucket' => $bucket,
        'truncated' => count($rows) >= $limit,
        'series' => (object) $series,
    ];
}

function event_list(PDO $pdo, array $device): array
{
    $type = query_name('type');
    $now = mma_now_ms();
    $to = query_int('to', $now, 0, $now + 86400000);
    $from = query_int('from', $to - 86400000, 0, $to);
    $limit = query_int('limit', 50, 1, 500);

    $params = [$device['id'], mma_ms_to_datetime($from), mma_ms_to_datetime($to)];
    $filter = 'device_id = ? AND occurred_at BETWEEN ? AND ?';
    if ($type !== null) {
        $filter .= ' AND type = ?';
        $params[] = $type;
    }
    $query = $pdo->prepare('SELECT id, type, ' . sql_ms('occurred_at') . " AS t, data
        FROM events WHERE {$filter} ORDER BY occurred_at DESC, id DESC LIMIT {$limit}");
    $query->execute($params);

    return array_map(static fn (array $row): array => [
        'id' => (int) $row['id'],
        'type' => $row['type'],
        't' => (int) $row['t'],
        'data' => mma_decode_data($row['data']),
    ], $query->fetchAll());
}
