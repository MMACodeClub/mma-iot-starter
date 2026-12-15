// Kopiere diese Datei nach secrets.h (im selben Ordner) und trage eure Werte ein.
// secrets.h steht in .gitignore: Passwörter und Schlüssel gehören nicht ins Repo!

#define WIFI_SSID "WLAN-NAME"
#define WIFI_PASSWORD "WLAN-PASSWORT"

// Eure Projektadresse mit /api/ am Ende
#define MMA_API_URL "https://dein-projekt.ch/api/"

// Den Schlüssel erzeugt ihr in der Web-App unter «Gerät koppeln». Er wird nur einmal angezeigt.
#define MMA_DEVICE_KEY "mmad_HIER_DEN_SCHLUESSEL_EINFUEGEN"

// Für HTTPS hier das Root-Zertifikat einsetzen. Siehe docs/geraet-esp32.md, Abschnitt 5.
// Ersetzt die leere Zeichenkette durch R"PEM( ... )PEM" inklusive der PEM-Zeilen.
static const char MMA_ROOT_CA[] = "";
