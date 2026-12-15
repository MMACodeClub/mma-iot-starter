# Hardware-Duo: ESP32

Die Vorlage `firmware/esp32/mma_geraet/` läuft ohne zusätzliche Hardware: Sie misst die WLAN-Signalstärke, meldet Tastendrücke auf der BOOT-Taste und schaltet die eingebaute LED per Befehl aus der Web-App. Ihr ersetzt danach drei markierte Abschnitte durch euer Projekt.

## 1. Arduino IDE einrichten (einmalig)

1. [Arduino IDE 2](https://www.arduino.cc/en/software) installieren.
2. **Einstellungen → Zusätzliche Boardverwalter-URLs:**
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
3. **Boardverwalter:** «esp32» von Espressif Systems installieren.
4. **Bibliotheksverwalter:** «ArduinoJson» von Benoit Blanchon installieren (Version 7).

Wird das Board nicht erkannt: USB-Kabel tauschen (viele Kabel können nur laden) und gegebenenfalls den Treiber für den USB-Chip installieren (CP210x oder CH340, steht auf dem Board).

## 2. Erstes Flashen

1. `firmware/esp32/mma_geraet/mma_geraet.ino` öffnen. Die IDE zeigt auch `MmaDevice.h` und `MmaDevice.cpp` als Tabs.
2. `secrets.example.h` im selben Ordner nach **`secrets.h`** kopieren und ausfüllen:

   ```cpp
   #define WIFI_SSID "IoT-Atelier"
   #define WIFI_PASSWORD "…"
   #define MMA_API_URL "https://eure-adresse/api/"
   #define MMA_DEVICE_KEY "mmad_…"   // aus der Web-App: «Gerät koppeln»
   ```

   Die Web-App zeigt euch beim Koppeln die zwei Zeilen für `MMA_API_URL` und `MMA_DEVICE_KEY` zum Kopieren an.
   Ergänzt vor dem Hochladen das Root-Zertifikat gemäss Abschnitt 5.
3. Board wählen (z.B. «ESP32 Dev Module» oder «ESP32S3 Dev Module») und Port wählen, hochladen.
4. **Serieller Monitor** auf 115200 Baud öffnen. Ihr seht:

   ```text
   🚀 MMA-Gerät startet
   📶 Verbinde mit WLAN «IoT-Atelier»... verbunden, IP 192.168.8.23
   📡 Sende alle 10 s an https://eure-adresse/api/
   🔘 Taste: {"dauer_ms":417}
   ✅ 5 Messwerte, 1 Ereignis gesendet
   📥 Befehl «led»
   ```

5. Im Dashboard ist das Gerät jetzt «online». Sendet den Befehl `led` mit `{"an": true}`.

## 3. Euer Gerät bauen

In `mma_geraet.ino` sind drei Abschnitte markiert:

| Abschnitt | Was ihr tut |
| --- | --- |
| **1. Sensoren** in `messen()` | Sensoren auslesen, `device.reading("name", wert)` |
| **2. Ereignisse** | Aus den Werten erkennen, was passiert ist: `device.event("name", "{\"feld\":1}")` |
| **3. Befehle** in `befehl()` | Auf Befehle aus der Web-App reagieren, `result` setzen, `true`/`false` zurückgeben. `cmd.userId` sagt, wer den Befehl geschickt hat. |

Namen und Einheiten kommen aus eurem [Datenvertrag](../DATENVERTRAG.md).

### Ereignisse statt Rohwerte

Die Vorlage zeigt zwei Muster, die ihr fast immer braucht:

- **Hysterese:** Zwei Schwellen statt einer. Alarm unter -75 dBm, Entwarnung erst über -70 dBm. Mit nur einer Schwelle springt ein Wert, der um die Grenze pendelt, ständig hin und her.
- **Entprellen:** Ein Tastendruck zählt erst, wenn der Zustand 30 ms stabil ist. Mechanische Kontakte prellen.

Weitere Ideen: gleitender Durchschnitt gegen Rauschen, Spitzenwert und Dauer eines Vorgangs (Hang, Sprung, Tür offen), Zählen statt Speichern (Personen pro Minute), Zustandsautomat (wartet → aktiv → fertig).

### Wie viel senden?

Die Datenbank ist für einige Werte pro Sekunde gemacht, nicht für hunderte. Faustregeln:

- **Langsame Grössen** (Temperatur, CO₂, Licht): alle 5–60 s messen.
- **Schnelle Signale** (Kraft, Beschleunigung, Audio): auf dem Gerät mit hoher Rate messen und auswerten, nur das Ergebnis als Ereignis senden. Wer den Verlauf zeigen will, sendet einen Wert pro 100–500 ms.
- **Senden:** gesammelt alle 10 s (Standard). Das schont Akku, Netz und Server.

### Was `MmaDevice` für euch erledigt

- WLAN verbinden und nach Abbrüchen neu verbinden.
- Bis zu 300 Messwerte und 30 Ereignisse puffern. Ist das WLAN weg, wird später nachgeliefert, mit der richtigen Messzeit. Läuft der Puffer über, fallen die ältesten Werte weg.
- Gesammelt senden, höchstens 100 Messwerte pro Request.
- Ein Paket, dessen Antwort verloren ging, mit derselben Paket-ID nochmals senden: Der Server speichert es nicht doppelt.
- Befehle aus der Antwort ausführen und quittieren. Ein Befehl wird auch dann nur einmal ausgeführt, wenn er doppelt ankommt.

**Achtung:** Während des Sendens (bis zu 8 s bei schlechtem Netz) läuft `loop()` nicht weiter. Für Sensoren, die lückenlos gemessen werden müssen, lest ihr in einem eigenen FreeRTOS-Task oder mit einem Hardware-Timer und übergebt nur die Ergebnisse an `device`.

Einstellungen in `setup()`:

```cpp
device.setUploadInterval(10000);       // alle 10 s senden
device.setCommandPollInterval(2000);   // zusätzlich alle 2 s Befehle abholen (Standard: 0 = aus)
```

## 4. WLAN

- **eduroam funktioniert nicht** (WPA2-Enterprise mit Login). Nutzt das IoT-WLAN eurer Lehrperson oder einen Handy-Hotspot.
- Die meisten ESP32 können nur **2,4 GHz**. Beim Handy-Hotspot «Kompatibilität maximieren» bzw. 2,4 GHz einschalten.
- WLANs mit Anmeldeseite (Hotel, Bahn) gehen nicht.

## 5. HTTPS-Zertifikat

Der ESP32 überträgt Daten erst mit HTTPS und einem Root-Zertifikat. Ersetzt den leeren Wert in `secrets.h`. Nach dem WLAN-Start braucht die Uhr für die Prüfung kurz Internetzugang.

```bash
openssl s_client -showcerts -connect eure-adresse:443 </dev/null
```

Das letzte Zertifikat der Kette nennt im Feld «issuer» die Root-Zertifizierungsstelle (bei Let's Encrypt z.B. «ISRG Root X1»). Dieses Root-Zertifikat ladet ihr bei der Zertifizierungsstelle als PEM herunter und fügt es in `secrets.h` ein:

```cpp
static const char MMA_ROOT_CA[] = R"PEM(
-----BEGIN CERTIFICATE-----
…
-----END CERTIFICATE-----
)PEM";
```

Nehmt das Root-Zertifikat, nicht das eurer Domain: Das Domain-Zertifikat wird alle paar Monate erneuert, das Root-Zertifikat gilt viele Jahre.

## 6. Häufige Fehler

| Ausgabe im seriellen Monitor | Ursache |
| --- | --- |
| `secrets.h fehlt` beim Kompilieren | `secrets.example.h` nach `secrets.h` kopieren |
| `ArduinoJson.h: No such file` | Bibliothek ArduinoJson installieren |
| Punkte ohne Ende bei «Verbinde mit WLAN» | Name/Passwort falsch, 5-GHz-Netz oder eduroam |
| `🔑 Der Server kennt diesen Geräteschlüssel nicht` | Schlüssel falsch kopiert, erneuert oder Gerät gelöscht |
| `❌ Paket verworfen (400): …readings[0].metric…` | Name ungültig: klein, ohne Leerzeichen und Umlaute |
| `⏳ Keine Verbindung zum Server` | Adresse in `MMA_API_URL` prüfen, im Browser öffnen |
| `❌ Messwert … ist keine Zahl` | Sensor liefert `NaN`: Verkabelung und Bibliothek prüfen |
