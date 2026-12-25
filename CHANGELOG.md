# Änderungen

Alle nennenswerten Änderungen an der Kasse, neueste zuerst. Die Versionsnummern folgen [SemVer](https://semver.org/lang/de/); wann welche Stelle steigt, steht in der README unter „Versionen“.

## Unveröffentlicht

### Behoben
- Beträge mit Punkt als Dezimalzeichen („45.50“) wurden 100-fach gebucht; jetzt gelten sie als 45,50 €

## 1.1.1 – 2026-12-21

### Geändert
- Supabase-Bibliothek (Anmeldung und Datenbank) auf 2.120.1 aktualisiert

## 1.1.0 – 2026-12-21

### Neu
- Dunkles Design als Standard, Schalter hell/dunkel in der Kopfzeile
- Haken nach dem Speichern, der sich selbst zeichnet
- Nach „Rückgängig“ leuchtet der wiederhergestellte Eintrag kurz auf
- Übersicht: Geburtstage der nächsten zwei Wochen
- Versionsnummer und Zeitstempel in der Fußzeile

### Behoben
- Verlauf des Kassenstands: Der Wert bleibt nach dem Antippen stehen, die Punkte liegen nach Datum, keine irreführende Fläche mehr unter der Linie
- Prozentzahlen bei Bankkonto und PayPal besser lesbar
- Kein heller Rand mehr um die Kopfzeile

## 1.0.0 – 2026-12-19

Erster vollständiger Stand: Buchungen, Beiträge, Mitglieder, Belege, Kassenbericht, Import und Export, als Variante für claude.ai und für GitHub Pages mit Supabase.
