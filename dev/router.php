<?php
// php -S 127.0.0.1:8080 -t public dev/router.php
// Ausschliesslich lokale Vorschau. Keine API, kein Zugriff auf config.php.
if (PHP_SAPI !== 'cli-server' || $_SERVER['REMOTE_ADDR'] !== '127.0.0.1'
    || !preg_match('/^(127\.0\.0\.1|localhost)(:\d+)?$/D', $_SERVER['HTTP_HOST'])) {
    http_response_code(403);
    exit;
}
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/' || $path === '/index.html') {
    $html = file_get_contents(__DIR__ . '/../public/index.html');
    echo preg_replace('~<script defer src="https://auth\.mmacodeclub\.ch/sdk/.*?</script>\s*<script defer src="check.js"></script>~',
        '<script defer src="preview.js"></script>', $html);
} elseif ($path === '/preview.js') {
    header('Content-Type: text/javascript');
    readfile(__DIR__ . '/preview.js');
} elseif (preg_match('~^/[a-zA-Z0-9_/-]+\.(css|js|png|jpg|webp|svg|woff2|mp4|html)$~D', $path)) {
    return false;
} else {
    http_response_code(404);
}
