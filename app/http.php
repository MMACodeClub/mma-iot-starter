<?php
declare(strict_types=1);
ini_set('display_errors', '0');

// Für JSON-API-Endpunkte: Diese Datei setzt JSON-Header, auch über auth.php.
// Für selbst erzeugte HTML-Seiten sind diese Helfer nicht als Seitenvorlage gedacht.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function json_error(int $status, string $message): never
{
    http_response_code($status);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

// Unbehandelte Ausnahmen bleiben als JSON lesbar. Keine Tokens, Zugangsdaten
// oder SQL-Inhalte protokollieren: Typ und Fundstelle helfen bei der Fehlersuche.
set_exception_handler(static function (Throwable $error): void {
    error_log(sprintf('MMA API: %s in %s:%d (Code %s)',
        get_class($error), basename($error->getFile()), $error->getLine(), $error->getCode()));
    if ($error instanceof PDOException) {
        json_error(500, 'Die Datenbankabfrage ist fehlgeschlagen. Ist die Tabelle importiert und stimmen die Spaltennamen?');
    }
    json_error(500, 'Auf dem Server ist ein Fehler passiert.');
});

// Liest ein JSON-Objekt. Die passenden Felder prüft anschliessend dein Endpunkt.
// $maxBytes: Geräte schicken grössere Pakete als Formulare, deshalb einstellbar.
function read_json(int $maxBytes = 10240): array
{
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
        json_error(415, 'Sende JSON mit Content-Type application/json.');
    }
    $body = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
    if ($body === false) json_error(400, 'Die Anfrage konnte nicht gelesen werden.');
    if (strlen($body) > $maxBytes) json_error(413, 'Die Anfrage ist zu gross.');
    $input = json_decode($body, true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($input) || !str_starts_with(ltrim($body), '{')) {
        json_error(400, 'Sende ein gültiges JSON-Objekt.');
    }
    return $input;
}

// Lässt nur die genannten HTTP-Methoden zu.
function allow_methods(string ...$methods): string
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!in_array($method, $methods, true)) {
        header('Allow: ' . implode(', ', $methods));
        json_error(405, 'Methode nicht unterstützt.');
    }
    return $method;
}

// Liest eine ganze Zahl aus der URL, z.B. ?device=3. Fehlt sie, gilt $default.
function query_int(string $name, ?int $default, int $min, int $max): ?int
{
    $raw = $_GET[$name] ?? null;
    if ($raw === null || $raw === '') return $default;
    if (!is_string($raw) || !preg_match('/^-?\d{1,15}$/D', $raw) || (int) $raw < $min || (int) $raw > $max) {
        json_error(400, "Der Parameter «{$name}» muss eine ganze Zahl zwischen {$min} und {$max} sein.");
    }
    return (int) $raw;
}

// Liest einen kurzen Namen aus der URL, z.B. ?metric=temperatur.
function query_name(string $name): ?string
{
    $raw = $_GET[$name] ?? null;
    if ($raw === null || $raw === '') return null;
    if (!is_string($raw) || !preg_match(MMA_NAME_PATTERN, $raw)) {
        json_error(400, "Der Parameter «{$name}» ist kein gültiger Name (a–z, 0–9, _ und höchstens 32 Zeichen).");
    }
    return $raw;
}

// Namen für Messgrössen, Ereignisse und Befehle: klein, ohne Leerzeichen, z.B. «co2» oder «tuer_offen».
const MMA_NAME_PATTERN = '/^[a-z][a-z0-9_]{0,31}$/D';
