# Datenschutz-Checkliste

Sensoren erfassen schnell mehr, als man denkt: Ein CO₂-Sensor verrät, wann jemand im Raum ist, ein Kraftsensor gehört zu einer bestimmten Person. Das Schweizer Datenschutzgesetz (nDSG) gilt, sobald sich Daten auf eine bestimmbare Person beziehen. Diese Checkliste hilft euch, das von Anfang an mitzudenken. Sie ersetzt keine Rechtsberatung.

## Grundsätze

| | Frage | Typische Massnahme in diesem Projekt |
| --- | --- | --- |
| ☐ | **Datenminimierung:** Brauchen wir diesen Wert wirklich? | Nur Messgrössen aus dem Datenvertrag senden. Lieber «3 Personen» als ein Bild. |
| ☐ | **Verarbeitung auf dem Gerät:** Kann das Gerät auswerten, statt Rohdaten zu senden? | Kamera- und Audiodaten verlassen das Gerät nie. Nur Zählungen, Klassen, Ereignisse. |
| ☐ | **Zweck:** Wofür genau verwenden wir die Daten? | Im Datenvertrag festhalten. Keine Auswertung zu einem anderen Zweck. |
| ☐ | **Transparenz:** Wissen Betroffene davon? | Schild beim Gerät: was gemessen wird, wozu, wer verantwortlich ist, Kontakt. |
| ☐ | **Zugriff:** Wer sieht welche Daten? | Geräte standardmässig privat. «Geteilt» nur, wenn eingetragene Teammitglieder sie sehen dürfen. |
| ☐ | **Aufbewahrung:** Wie lange speichern wir? | Frist festlegen und alte Daten löschen (siehe unten). |
| ☐ | **Sicherheit:** Sind Zugangsdaten geschützt? | `config.php`, `secrets.h`, `device.config.json` nie ins Repo. HTTPS. Bei Verdacht: «Neuer Schlüssel». |
| ☐ | **Löschen auf Wunsch:** Können wir Daten einer Person entfernen? | Gerät löschen entfernt alle zugehörigen Daten (`ON DELETE CASCADE`). |

## Kamera und Mikrofon

- Bilder und Ton werden **auf dem Gerät** verarbeitet und **nicht gespeichert**, auch nicht kurz in der Datenbank.
- Keine Gesichtserkennung oder Identifikation von Personen.
- Kamera so ausrichten, dass sie nur erfasst, was sie für den Zweck braucht (Velostand statt Gehweg).
- Ein sichtbares Schild ist Pflicht, sobald Menschen erfasst werden könnten.
- Im Unterricht: Klärt mit eurer Lehrperson, wo das Gerät stehen darf.

## Alte Daten löschen

In phpMyAdmin oder als eigener Endpunkt, den ihr regelmässig aufruft:

```sql
-- Messwerte und Ereignisse älter als 30 Tage löschen
DELETE FROM readings WHERE measured_at < UTC_TIMESTAMP() - INTERVAL 30 DAY;
DELETE FROM events   WHERE occurred_at < UTC_TIMESTAMP() - INTERVAL 30 DAY;
DELETE FROM commands WHERE created_at  < UTC_TIMESTAMP() - INTERVAL 30 DAY;
```

Weiterführend: [Eidgenössischer Datenschutz- und Öffentlichkeitsbeauftragter (EDÖB)](https://www.edoeb.admin.ch)
