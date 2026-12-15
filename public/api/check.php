<?php
// Nur während der Einrichtung. Keine Konfigurationswerte oder SQL-Fehler ausgeben.
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'GET') { http_response_code(405); exit; }
$checks = [
    'php' => PHP_VERSION_ID >= 80400,
    'extensions' => extension_loaded('curl') && extension_loaded('pdo_mysql') && extension_loaded('mbstring'),
    'files' => is_file(__DIR__ . '/.htaccess') && is_file(dirname(__DIR__) . '/.htaccess'),
    'config' => false,
];
ob_start();
try {
    $root = dirname(__DIR__, 2);
    $config = require $root . '/config.php';
    if (!is_array($config)) throw new Exception();
    if (empty($config['setup'])) { ob_end_clean(); echo '{}'; exit; }
    require $root . '/app/config-validation.php';
    foreach (['auth_url','app_origin','db_host','db_name','db_user','db_password'] as $key) {
        $value = $config[$key] ?? null;
        if (!is_string($value) || trim($value) === '' || str_starts_with($value, 'DEIN_')) {
            throw new Exception();
        }
    }
    $checks['config'] = mma_https_origin($config['app_origin']) && mma_https_origin($config['auth_url']);
    if ($checks['config']) {
        $checks['origin'] = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'
            && 'https://' . strtolower($_SERVER['HTTP_HOST']) === $config['app_origin'];
        $checks['auth'] = false;
        if (extension_loaded('curl')) {
            $curl = curl_init($config['auth_url'] . '/healthz');
            curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 4]);
            $health = json_decode((string) curl_exec($curl), true);
            $checks['auth'] = curl_getinfo($curl, CURLINFO_HTTP_CODE) === 200 && ($health['ok'] ?? false) === true;
        }
        $checks['db'] = false;
        require_once $root . '/app/db.php';
        $db = mma_connect($config);
        $checks['db'] = true;
        $checks['tables'] = false;
        $db->query('SELECT id FROM users LIMIT 0');
        $db->query('SELECT id, user_id, demo FROM devices LIMIT 0');
        foreach (['device_members', 'readings', 'events', 'commands', 'ingest_batches'] as $table) {
            $db->query("SELECT device_id FROM $table LIMIT 0");
        }
        $checks['tables'] = true;
    }
} catch (Throwable $error) {
    // Der zuletzt begonnene Schritt bleibt auf false.
}
ob_end_clean();
echo json_encode($checks);
