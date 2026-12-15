<?php
declare(strict_types=1);
require_once __DIR__ . '/http.php';

// ─── Einstellungen ────────────────────────────────────────────────────────────
// Diese Werte dürft ihr für euer Projekt anpassen.

// Nach so vielen Sekunden verfallen Befehle, die kein Gerät abgeholt hat.
// Sonst führt ein Gerät nach einer Stunde offline plötzlich 50 alte Befehle aus.
const MMA_COMMAND_TTL_SECONDS = 600;

// So lange gilt ein Gerät nach dem letzten Kontakt als «online».
const MMA_ONLINE_SECONDS = 120;

// Höchstens so viele Geräte pro Person.
const MMA_MAX_DEVICES_PER_USER = 20;

// ─── Zeit ─────────────────────────────────────────────────────────────────────
// Zeiten reisen als Unix-Zeit in Millisekunden (wie Date.now() in JavaScript).
// In der Datenbank liegen sie als DATETIME(3) in UTC, damit sie in phpMyAdmin lesbar sind.

function mma_now_ms(): int
{
    return (int) floor(microtime(true) * 1000);
}

function mma_ms_to_datetime(int $ms): string
{
    return gmdate('Y-m-d H:i:s', intdiv($ms, 1000)) . sprintf('.%03d', $ms % 1000);
}

// SQL-Ausdruck, der eine DATETIME(3)-Spalte als Millisekunden-Zahl liefert.
function sql_ms(string $column): string
{
    return "CAST(ROUND(UNIX_TIMESTAMP({$column}) * 1000) AS SIGNED)";
}

// Messzeit eines Eintrags vom Gerät:
//   "t":      Unix-Zeit in ms (für Geräte mit Uhr: Raspberry Pi, Laptop)
//   "age_ms": vor wie vielen ms gemessen (für Geräte ohne Uhr: ESP32)
//   nichts:   jetzt
function mma_entry_time(array $entry, int $nowMs, string $where): int
{
    if (array_key_exists('t', $entry)) {
        $t = $entry['t'];
        if (!is_int($t) && !is_float($t)) json_error(400, "{$where}.t muss eine Zahl sein (Unix-Zeit in Millisekunden).");
        $t = (int) round($t);
        if ($t < $nowMs - 7 * 86400000 || $t > $nowMs + 300000) {
            json_error(400, "{$where}.t liegt nicht in den letzten 7 Tagen. Ist es wirklich Unix-Zeit in Millisekunden?");
        }
        return $t;
    }
    if (array_key_exists('age_ms', $entry)) {
        $age = $entry['age_ms'];
        if (!is_int($age) || $age < 0 || $age > 7 * 86400000) {
            json_error(400, "{$where}.age_ms muss eine ganze Zahl zwischen 0 und 7 Tagen (in ms) sein.");
        }
        return $nowMs - $age;
    }
    return $nowMs;
}

// ─── JSON-Zusatzdaten ─────────────────────────────────────────────────────────

// Ereignis-Details und Befehls-Parameter werden als JSON-Text gespeichert.
function mma_encode_data(mixed $data, string $where): ?string
{
    if ($data === null) return null;
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    if ($json === false || strlen($json) > 1000) {
        json_error(400, "{$where} darf als JSON höchstens 1000 Zeichen lang sein.");
    }
    return $json;
}

function mma_decode_data(?string $json): mixed
{
    return $json === null ? null : json_decode($json, true);
}

// ─── Geräteschlüssel ──────────────────────────────────────────────────────────
// Ein Schlüssel sieht so aus: mmad_ + 40 Hex-Zeichen. Er wird nur einmal angezeigt.
// In der Datenbank liegt nur sein SHA-256-Hash: Wer die Datenbank sieht, kann
// sich damit nicht als Gerät ausgeben.

function mma_new_device_key(): string
{
    return 'mmad_' . bin2hex(random_bytes(20));
}

function mma_key_hash(string $key): string
{
    return hash('sha256', $key);
}

function mma_key_hint(string $key): string
{
    return substr($key, 0, 9) . '…';
}

// Für Geräte-Endpunkte: prüft den Header X-Device-Key und liefert das Gerät.
function mma_require_device(PDO $pdo): array
{
    $key = $_SERVER['HTTP_X_DEVICE_KEY'] ?? '';
    if (!is_string($key) || !preg_match('/^mmad_[0-9a-f]{40}$/D', $key)) {
        json_error(401, 'Geräteschlüssel fehlt oder hat das falsche Format. Sende ihn im Header X-Device-Key.');
    }
    $query = $pdo->prepare('SELECT id, user_id, name FROM devices WHERE key_hash = ?');
    $query->execute([mma_key_hash($key)]);
    $device = $query->fetch();
    if (!$device) {
        json_error(401, 'Unbekannter Geräteschlüssel. Wurde das Gerät gelöscht oder der Schlüssel erneuert?');
    }
    $pdo->prepare('UPDATE devices SET last_seen_at = UTC_TIMESTAMP(3) WHERE id = ?')->execute([$device['id']]);
    $device['id'] = (int) $device['id'];
    return $device;
}

// ─── Zugriff aus der Web-App ──────────────────────────────────────────────────

// Liefert ein Gerät, wenn die angemeldete Person es sehen darf.
// $need: 'read' (Daten ansehen), 'command' (Befehle senden) oder 'owner' (ändern, löschen).
// Fremde, nicht geteilte Geräte melden wir als «nicht gefunden», nicht als «verboten»:
// So verrät die API nicht, welche Geräte-IDs es gibt.
function mma_find_device(PDO $pdo, array $user, int $deviceId, string $need = 'read'): array
{
    $query = $pdo->prepare('SELECT d.id, d.user_id, d.name FROM devices d
        LEFT JOIN device_members m ON m.device_id = d.id AND m.user_id = ?
        WHERE d.id = ? AND (d.user_id = ? OR m.user_id IS NOT NULL)');
    $query->execute([$user['id'], $deviceId, $user['id']]);
    $device = $query->fetch();
    if (!$device) json_error(404, 'Dieses Gerät wurde nicht gefunden.');
    if (!in_array($need, ['read', 'command', 'owner'], true)) json_error(403, 'Zugriff nicht erlaubt.');
    if ($need === 'owner' && $device['user_id'] !== $user['id']) {
        json_error(403, 'Das darf nur die Person, der dieses Gerät gehört.');
    }
    $device['id'] = (int) $device['id'];
    return $device;
}

// Liest die Geräte-ID aus der URL (?device=3) oder aus dem JSON (device: 3).
function mma_device_id(mixed $raw): int
{
    if (is_string($raw) && preg_match('/^\d{1,10}$/D', $raw)) $raw = (int) $raw;
    if (!is_int($raw) || $raw < 1) json_error(400, 'Bitte gib eine gültige Geräte-ID an (device).');
    return $raw;
}

// ─── Befehle ──────────────────────────────────────────────────────────────────

function mma_expire_commands(PDO $pdo, int $deviceId): void
{
    $pdo->prepare("UPDATE commands SET status = 'expired'
        WHERE device_id = ? AND status IN ('pending', 'delivered')
        AND created_at < UTC_TIMESTAMP(3) - INTERVAL " . MMA_COMMAND_TTL_SECONDS . ' SECOND')
        ->execute([$deviceId]);
}

// Offene Befehle für ein Gerät. Sie bleiben offen, bis das Gerät sie quittiert:
// Geht eine Antwort verloren, bekommt das Gerät den Befehl beim nächsten Mal nochmals.
function mma_open_commands(PDO $pdo, int $deviceId): array
{
    mma_expire_commands($pdo, $deviceId);
    $query = $pdo->prepare('SELECT id, name, payload, user_id, ' . sql_ms('created_at') . " AS t
        FROM commands WHERE device_id = ? AND status IN ('pending', 'delivered') ORDER BY id LIMIT 20");
    $query->execute([$deviceId]);
    $commands = $query->fetchAll();
    if ($commands) {
        $pdo->prepare("UPDATE commands SET status = 'delivered', delivered_at = UTC_TIMESTAMP(3)
            WHERE device_id = ? AND status = 'pending' AND id <= ?")
            ->execute([$deviceId, end($commands)['id']]);
    }
    return array_map(static fn (array $c): array => [
        'id' => (int) $c['id'],
        'name' => $c['name'],
        'payload' => mma_decode_data($c['payload']),
        'user_id' => $c['user_id'],
        't' => (int) $c['t'],
    ], $commands);
}

// ─── Antworten ────────────────────────────────────────────────────────────────

function json_out(mixed $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    exit;
}
