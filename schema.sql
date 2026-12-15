-- In DEINE Projektdatenbank importieren (phpMyAdmin → Importieren),
-- nicht in die Datenbank des Auth-Service. Alle Zeiten sind UTC.

-- Personen aus dem MMA-Login. Wird beim ersten API-Aufruf automatisch gefüllt.
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Geräte gehören einer Person. Vom Geräteschlüssel speichern wir nur den Hash.
-- demo = 1 veröffentlicht nur die Messwerte der letzten Stunde und den Gerätenamen.
CREATE TABLE IF NOT EXISTS devices (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(60) NOT NULL,
    key_hash CHAR(64) NOT NULL,
    key_hint VARCHAR(16) NOT NULL,
    demo TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(3) NOT NULL,
    last_seen_at DATETIME(3) NULL,
    UNIQUE KEY uq_devices_key (key_hash),
    KEY ix_devices_user (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Nur eingetragene Teammitglieder dürfen mitlesen und Befehle senden.
CREATE TABLE IF NOT EXISTS device_members (
    device_id INT UNSIGNED NOT NULL,
    user_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    PRIMARY KEY (device_id, user_id),
    FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Messwerte: eine Zeile pro Wert. metric ist der Name der Messgrösse, z.B. «co2».
-- Die Einheit legt ihr im Datenvertrag fest, nicht in der Datenbank.
CREATE TABLE IF NOT EXISTS readings (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    device_id INT UNSIGNED NOT NULL,
    metric VARCHAR(32) NOT NULL,
    value DOUBLE NOT NULL,
    measured_at DATETIME(3) NOT NULL,
    KEY ix_readings_series (device_id, metric, measured_at),
    FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Ereignisse: Was das Gerät erkannt hat, z.B. «tuer_offen» oder «hang_ende».
-- data enthält optionale Details als JSON-Text.
CREATE TABLE IF NOT EXISTS events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    device_id INT UNSIGNED NOT NULL,
    type VARCHAR(32) NOT NULL,
    data TEXT NULL,
    occurred_at DATETIME(3) NOT NULL,
    KEY ix_events_device (device_id, occurred_at),
    FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Befehle von der Web-App ans Gerät (Rückkanal).
-- status: pending → delivered → done | failed. Nicht abgeholte verfallen (expired).
CREATE TABLE IF NOT EXISTS commands (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    device_id INT UNSIGNED NOT NULL,
    user_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(32) NOT NULL,
    payload TEXT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'pending',
    result VARCHAR(255) NULL,
    created_at DATETIME(3) NOT NULL,
    delivered_at DATETIME(3) NULL,
    done_at DATETIME(3) NULL,
    KEY ix_commands_device (device_id, status, id),
    FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Bereits empfangene Pakete. Schickt ein Gerät ein Paket nach einem
-- Verbindungsabbruch nochmals, wird es nicht doppelt gespeichert.
CREATE TABLE IF NOT EXISTS ingest_batches (
    device_id INT UNSIGNED NOT NULL,
    batch_id VARCHAR(64) NOT NULL,
    received_at DATETIME(3) NOT NULL,
    PRIMARY KEY (device_id, batch_id),
    FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
