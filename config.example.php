<?php
// Kopiere diese Vorlage nach config.php. config.php bleibt aus Git ausgeschlossen.
return [
    'setup' => true, // Nach dem ersten Test auf false stellen.
    'auth_url' => 'https://auth.mmacodeclub.ch', // Unverändert lassen.
    'app_origin' => 'https://dein-projekt.ch', // Deine Projektadresse, ohne Pfad oder / am Ende.
    // Diese vier Angaben findest du bei deiner Datenbank im Hostpoint Control Panel.
    'db_host' => 'DEIN_DATENBANKHOST',
    'db_name' => 'DEIN_DATENBANKNAME',
    'db_user' => 'DEIN_DATENBANKBENUTZER',
    'db_password' => 'DEIN_DATENBANKPASSWORT',
];
