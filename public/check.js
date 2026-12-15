// Der Check läuft getrennt vom Login, auch wenn das SDK nicht lädt.
const panel = document.querySelector('#setup');
const steps = {
  php: ['PHP', 'Wähle PHP 8.4 oder 8.5 bei Hostpoint.'],
  extensions: ['PHP-Erweiterungen', 'Aktiviere cURL, mbstring und PDO MySQL.'],
  files: ['Serverdateien', 'Lade public/.htaccess und public/api/.htaccess hoch.'],
  config: ['Konfiguration', 'Kopiere config.example.php nach config.php und ersetze alle Platzhalter.'],
  origin: ['Projektadresse', 'Prüfe HTTPS und app_origin ohne abschliessenden Schrägstrich.'],
  headers: ['Browserregeln', 'Lade beide .htaccess-Dateien mit hoch und prüfe den Document-Root.'],
  auth: ['MMA Auth', 'Prüfe auth_url und versuche es später erneut.'],
  db: ['Datenbank', 'Vergleiche die vier Datenbankangaben mit Hostpoint.'],
  tables: ['Tabellen', 'Importiere schema.sql in deine leere Projektdatenbank.'],
};
async function check() {
  try {
    const response = await fetch('api/check.php', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (!Object.keys(result).length) return;
    result.headers = response.headers.get('Content-Security-Policy')?.includes('connect-src')
      && response.headers.has('Permissions-Policy');
    const list = panel.querySelector('ul');
    for (const [id, [name, help]] of Object.entries(steps)) {
      const item = document.createElement('li');
      item.textContent = !(id in result) ? '○ ' + name + ' – ausstehend'
        : result[id] ? '✓ ' + name : '× ' + name + ' – ' + help;
      list.append(item);
    }
    if (Object.values(result).every(Boolean)) {
      if (await window.mmaAuth?.user()) return;
      panel.querySelector('p').textContent = 'Bereit. Melde dich oben an und teste die App.';
    }
  } catch {
    panel.querySelector('p').textContent = 'Prüfe die PHP-Version, den Ordner public und beide .htaccess-Dateien.';
  }
  panel.hidden = false;
}
check();
