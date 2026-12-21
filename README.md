# Kasse Wesselbleker Prinzen

Die Mannschaftskasse der **Wesselbleker Prinzen im UHC** (Uhlenhorster Hockeyclub e.V., Hamburg).
Mit ihr erfasst der Kassenwart Einnahmen und Ausgaben, verbucht die Quartalsbeiträge der Mitglieder und erstellt den jährlichen Kassenbericht. Alle anderen Prinzen können die Kasse ansehen, aber nichts ändern.

Die App gibt es in zwei Varianten aus demselben Code. Beide haben **getrennte Daten**.

| | claude.ai | GitHub Pages |
|---|---|---|
| Adresse | https://claude.ai/artifact/Nf6DdgYqg8xNbBpyWYy13N | https://bvbrulez.github.io/mannschaftskasse/ |
| Speicher | claude.ai | Supabase (Datenbank, Anmeldung, Belege) |
| Anmeldung | Claude-Konto | E-Mail und Passwort: ein Konto für den Kassenwart, ein gemeinsames Lesekonto für alle Prinzen |
| Prinzen freischalten | über „Teilen“ mit „Kann ansehen“ | Zugangsdaten des Lesekontos weitergeben |
| Kopf und Favicon | gezeichnete Krone | Wappen des Uhlenhorster HC (`assets/pages/`) |
| Als App aufs Handy | – | ja, mit Wappen als Symbol (siehe unten) |
| Bauen | `npm run build` | `npm run build:pages` |

Einrichtung der Pages-Variante: siehe [Abschnitt 19](#19-github-pages-mit-supabase).

---

## Inhalt

1. [Überblick](#1-überblick)
2. [Rollen und Zugriff](#2-rollen-und-zugriff)
3. [Erste Einrichtung](#3-erste-einrichtung)
4. [Bedienung: Aufbau der Oberfläche](#4-bedienung-aufbau-der-oberfläche)
5. [Übersicht](#5-übersicht)
6. [Beiträge](#6-beiträge)
7. [Buchungen](#7-buchungen)
8. [Belege](#8-belege)
9. [Mitglieder](#9-mitglieder)
10. [Zahlungserinnerung](#10-zahlungserinnerung)
11. [Kassenbericht](#11-kassenbericht)
12. [Einstellungen](#12-einstellungen)
13. [Rechenregeln](#13-rechenregeln)
14. [Datenmodell](#14-datenmodell)
15. [Technik](#15-technik)
16. [Datenschutz](#16-datenschutz)
17. [Fehlermeldungen und Lösungen](#17-fehlermeldungen-und-lösungen)
18. [Dateien](#18-dateien)
19. [GitHub Pages mit Supabase](#19-github-pages-mit-supabase)
20. [Betrieb: Wachhalten und Sicherung](#20-betrieb-wachhalten-und-sicherung)

---

## 1. Überblick

| Was | Wie |
|---|---|
| Konten | **Bankkonto** und **PayPal**, jeweils mit eigenem Anfangsstand |
| Start | **Q1 2027** (1. Januar 2027). Davor gibt es keine Buchungen; frühere Beträge stecken im Anfangsstand. |
| Beitrag | Ein fester Betrag pro Mitglied und Quartal, für alle gleich. Änderungen gelten nur für künftige Quartale. |
| Buchungsarten | Einnahme, Ausgabe, Umbuchung zwischen den beiden Konten |
| Belege | Foto oder PDF zu jeder Einnahme und Ausgabe, bis zu 5 Stück |
| Auswertungen | Kassenstand, Quartalsverlauf, Ausgaben nach Kategorie, offene Beiträge, Kassenbericht pro Jahr |
| Import | Kontoauszüge von Bank und PayPal als CSV, mit Vorschlägen für jede Buchung |
| Export | Buchungen als CSV, Kassenbericht als druckfertige HTML-Datei oder als Text |
| Sicherheit | Löschen lässt sich rückgängig machen; Geburtsdatum und Telefon sieht nur der Kassenwart |
| Geräte | Handy, Tablet und Computer, dunkles Design, per Schalter oben auf hell umstellbar |

Die App ist eine einzelne Webseite auf claude.ai. Es muss nichts installiert werden. Änderungen des Kassenwarts erscheinen bei allen, die die Seite geöffnet haben, sofort und ohne Neuladen.

---

## 2. Rollen und Zugriff

Es gibt genau zwei Rollen.

| | **Kassenwart** | **Prinz** |
|---|---|---|
| Wer | Der Besitzer der Seite auf claude.ai | Jeder, der mit „Kann ansehen“ eingeladen wurde |
| Anzeige oben rechts | „Kassenwart“ | „Prinz · nur lesen“ |
| Kassenstand, Beiträge, Buchungen, Bericht, Mitglieder ansehen | ja | ja |
| Belege ansehen | ja | ja |
| Buchungen anlegen, ändern, löschen | ja | nein |
| Mitglieder anlegen, ändern, löschen | ja | nein |
| Belege hochladen und entfernen | ja | nein |
| Zahlungserinnerungen erstellen | ja | nein |
| CSV-Export, Bericht als Datei speichern | ja | nein |
| Bericht als Text kopieren | ja | ja |
| Kontoauszug importieren | ja | nein |
| Geburtsdatum mit Jahr, Telefonnummer | ja | nein (nur Tag und Monat des Geburtstags) |
| Einstellungen | ja | nicht sichtbar |

### So bekommen die Prinzen Zugriff (claude.ai)

1. Seite öffnen und oben auf **Teilen** tippen.
2. Die Prinzen mit ihrer E-Mail-Adresse einladen und die Rolle **„Kann ansehen“** wählen.
3. Die Prinzen melden sich mit ihrem eigenen Claude-Konto an und öffnen den Link.

**GitHub Pages:** Es gibt genau zwei Konten:

| Konto | Rolle |
|---|---|
| E-Mail-Adresse des Kassenwarts | Kassenwart: liest und ändert alles |
| `reader@uhc-prinzen.de` | Prinz: gemeinsames Lesekonto für alle anderen |

Die Prinzen bekommen die Adresse der Seite und die Zugangsdaten des Lesekontos. Unten auf jeder Seite steht „Angemeldet als … · Abmelden“.

Der Schutz liegt nicht nur in der Oberfläche, sondern in den Speicherregeln: Lesen darf jeder Eingeladene, schreiben nur der Besitzer (`read: "view"`, `write: "owner"`). Wer nicht eingeladen oder nicht angemeldet ist, sieht keine Kassendaten, sondern nur den Hinweis, sich anzumelden.

---

## 3. Erste Einrichtung

Beim allerersten Öffnen zeigt die App dem Kassenwart einen Assistenten in zwei Schritten. Die Prinzen sehen in dieser Zeit nur „Der Kassenwart richtet die Kasse gerade ein.“

**Schritt 1: Grunddaten**

| Feld | Bedeutung |
|---|---|
| Mannschaftsname | Erscheint im Kopf, in Erinnerungen und im Bericht (Standard: Wesselbleker Prinzen) |
| Beitrag pro Quartal (€) | Pflicht, größer als 0, z. B. `30,00` |
| Startquartal | Q1 bis Q4 2027, voreingestellt Q1 2027 |
| Anfangsstand Bankkonto (€) | Stand am ersten Tag des Startquartals, vor allen Buchungen. 0 und negative Werte sind erlaubt. |
| Anfangsstand PayPal (€) | Ebenso |
| IBAN, Kontoinhaber, PayPal, Unterschrift | Freiwillig, nur für Zahlungserinnerungen (siehe [Abschnitt 12](#12-einstellungen)) |

**Schritt 2: Mitglieder**

Nach „Weiter zu den Mitgliedern“ springt die App in die Mitgliederliste. Dort lassen sich alle Namen auf einmal einfügen (siehe [Abschnitt 9](#9-mitglieder)).

> **Wichtig:** Ein Betrag, der schon im Anfangsstand steckt, darf nicht noch einmal als Buchung erfasst werden. Sonst wird er doppelt gezählt.

---

## 4. Bedienung: Aufbau der Oberfläche

### Kopfbereich
- Krone als Wappen, darüber „Mannschaftskasse · im UHC“, darunter der Mannschaftsname
- Rechts der Schalter **hell/dunkel** (Sonne/Mond), für Kassenwart und Prinzen. Ohne eigene Wahl ist die App dunkel, auch wenn das Gerät auf hell steht; die Wahl merkt sich jedes Gerät für sich.
- Daneben die eigene Rolle (Kassenwart oder Prinz); auf schmalen Handys (bis 420 px) ausgeblendet
- Kopf- und Fußleiste sind halbtransparent; der Inhalt scrollt sichtbar darunter durch

### Navigation
| Gerät | Navigation |
|---|---|
| Computer (ab 1000 px Breite) | Reiter oben: Übersicht · Beiträge · Buchungen · Bericht · Mitglieder · Einstellungen; Inhalte in zwei Spalten |
| Handy, Handy quer und Tablet (unter 1000 px) | Leiste unten mit Symbolen. Beim Kassenwart heißt der letzte Punkt **„Mehr“**; dort liegen Einstellungen und „Mitglieder verwalten“. Prinzen sehen stattdessen direkt „Mitglieder“. |

Die App merkt sich auf jedem Gerät, welche Ansicht zuletzt offen war.

Die Grenze liegt bei 1000 px, weil Wappen, Mannschaftsname, sechs Reiter, der Schalter hell/dunkel und das Rollen-Abzeichen erst ab dieser Breite nebeneinander passen. Ein Tablet hochkant (768 px) oder ein quer gehaltenes Handy bekommt deshalb die Handy-Ansicht in voller Breite: eine Spalte, Leiste unten, Dialoge als Blatt von unten.

**Schmale Handys (bis 420 px):** Titel und Unterzeilen in Listen dürfen zweizeilig werden, statt nach wenigen Buchstaben abgeschnitten zu werden. Bezeichnungen in Tabellen (z. B. lange Empfängernamen im Bericht) brechen um, Beträge nie. Die Beträge in den Kacheln werden etwas kleiner statt „1.200,0…“. Bis 360 px fällt bei „Wer muss noch zahlen?“ die Glocke weg (die ganze Zeile öffnet ohnehin die Erinnerung), und die Symbole links werden kleiner. Nichts ragt seitlich über den Bildschirm hinaus; das prüft ein Test für 320 px bis 1600 px.

### Plus-Knopf
Auf dem Handy sitzt rechts unten ein runder **+**-Knopf (nur beim Kassenwart). Er öffnet sofort eine neue Ausgabe; Einnahme oder Umbuchung wählt man oben im Formular.

### Formulare als Blatt
Alle Formulare und Details öffnen sich als Blatt, das von unten hereinfährt (auf dem Computer als Fenster in der Mitte).
- **Schließen:** „Abbrechen“/„Schließen“, Tippen auf den abgedunkelten Hintergrund, Escape-Taste oder (auf dem Handy) das Blatt am Griff bzw. an der Überschrift nach unten wischen
- Die App rechnet den Schwung des Wischens hoch: Würde das Blatt damit über die halbe Höhe hinaus rutschen, schließt es. Ein schneller Wisch genügt also auch bei kurzem Weg, ein langsamer Zug muss weiter gehen.
- Nach oben gibt das Blatt federnd nach
- Man kann das Blatt mitten in der Bewegung wieder greifen

### Rückmeldungen
- Kurze Meldungen am unteren Rand, z. B. „Buchung gespeichert“; auf Android-Handys zusätzlich ein kurzes Vibrieren
- Nach dem Speichern (Buchung, Import, Mitglied, Einstellungen, Passwort) zeichnet sich vor der Meldung ein grüner Haken; bei „Bewegung reduzieren“ steht er sofort fertig da
- Fehler erscheinen rot direkt im Formular, mit einem Hinweis, was zu tun ist
- **Rückgängig:** Nach dem Löschen einer Buchung oder eines Mitglieds steht 6 Sekunden lang „Rückgängig“ in der Meldung. Ein Tippen stellt alles wieder her, auch Belege und persönliche Daten. Der wiederhergestellte Eintrag leuchtet in der Liste kurz golden auf und wird bei Bedarf in den sichtbaren Bereich gescrollt.

### Barrierefreiheit
- Bei „Bewegung reduzieren“ im Betriebssystem werden Animationen durch kurzes Ein- und Ausblenden ersetzt
- Bei „Transparenz reduzieren“ werden die Leisten undurchsichtig
- Bei „Kontrast erhöhen“ bekommen Flächen deutliche Ränder
- Alle Knöpfe sind per Tastatur bedienbar und für Bildschirmleser beschriftet

---

## 5. Übersicht

Die Startseite zeigt die Lage der Kasse auf einen Blick.

**Kassenstand**
Summe aus Bankkonto und PayPal in großer Schrift. Darunter:
- **Verlauf** als Linie: Kassenstand am Start und am Ende jedes Monats bis heute; der goldene Punkt ist der heutige Stand. Die Zeile darunter nennt die Veränderung seit dem Start („Seit 01.01.2027: −90,00 €“). Mit dem Finger oder der Maus über die Linie fahren (oder sie antippen und die Pfeiltasten nutzen) zeigt Monat und Stand („Ende Januar 2027 · 1.230,00 €“); nach dem Antippen bleibt der Wert stehen, bis man woanders hintippt. Die Punkte liegen nach Datum, der laufende Monat ist also nur so breit wie seine bisherigen Tage. Die Höhe ist so gewählt, dass kleine Schwankungen klein aussehen: Die sichtbare Spanne umfasst mindestens ein Viertel des Höchststands. Die Linie erscheint ab dem ersten Tag des Startquartals.
- **Aufteilung** als dünner geteilter Balken (weiß Bankkonto, gold PayPal), die Anteile stehen in Prozent an den Kontonamen, darunter die beiden Einzelstände. Liegt das ganze Geld auf einem Konto, fällt der Balken weg; die Prozente an den Kontonamen bleiben.

**Aktuelles Quartal**
- Einnahmen (grün), Ausgaben und Saldo des laufenden Quartals (vor dem Start: des ersten Quartals)
- **Offene Beiträge:** Summe aller bereits fälligen, aber nicht bezahlten Beiträge, in Orange
- Anzahl der Mitglieder und Beitragshöhe
- Beim Kassenwart: Knöpfe „Ausgabe“ und „Einnahme“ sowie der Hinweis **„n Ausgaben ohne Beleg“**. Ein Tippen darauf öffnet die Buchungen, gefiltert auf Ausgaben ohne Beleg.

**Wer muss noch zahlen?**
Alle Mitglieder mit offenen Beiträgen, sortiert nach Höhe, jeweils mit den offenen Quartalen. Der Kassenwart öffnet per Tippen die [Zahlungserinnerung](#10-zahlungserinnerung). Bei mehr als sechs Mitgliedern zeigt die Karte zunächst die fünf mit den höchsten Beträgen; **Alle n anzeigen** klappt die Liste auf, **Weniger anzeigen** wieder zu.

**Geburtstage**
Alle Geburtstage der kommenden zwei Wochen (heute bis in 14 Tagen) mit Datum und „heute“, „morgen“ oder „in n Tagen“; der Kassenwart sieht zusätzlich das neue Alter. Steht keiner an, nennt die Karte den nächsten Geburtstag. Ausgetretene Mitglieder erscheinen nicht.

**Ausgaben nach Kategorie**
Balken pro Kategorie, größte zuerst.

**Verlauf nach Quartal**
Tabelle mit Einnahmen, Ausgaben, Saldo und laufendem Kassenstand für jedes Quartal ab dem Start bis zum laufenden Quartal (vor dem Start: nur das erste). Künftige Quartale stehen nicht als Nullzeilen darin, sondern in einer blassen Sammelzeile („Q3 2027 bis Q4 2027: noch nicht begonnen“). Unter 600 px Breite (Handy hochkant) werden nur Saldo und Stand gezeigt.

---

## 6. Beiträge

Die Beitragsübersicht für alle Mitglieder.

- **Quartalsauswahl:** Chips von Q1 2027 bis mindestens Q4 2027, danach wächst die Liste mit der Zeit mit.
- **Fortschritt:** „12 von 19 bezahlt“ und „360,00 € von 570,00 €“ mit Balken.
- **Handy:** Liste der Mitglieder mit Status für das gewählte Quartal.
- **Computer:** Tabelle mit allen Mitgliedern (Zeilen) und allen Quartalen (Spalten).

### Status pro Mitglied und Quartal

| Anzeige | Bedeutung |
|---|---|
| **✓ bezahlt** | Beitrag vollständig eingegangen |
| **20,00 € von 30,00 €** | Teilzahlung |
| **offen** (orange gefüllt) | Ein früheres Quartal ist nicht bezahlt: echter Rückstand |
| **offen** (orange umrandet) | Das laufende Quartal ist noch nicht bezahlt; es ist fällig, aber noch kein Rückstand |
| **ab 01.04.** | Quartal hat noch nicht begonnen (in der Tabelle als blasser Text) |
| **–** | Mitglied ist in diesem Quartal nicht beitragspflichtig (vor Eintritt oder nach Austritt) |

### Zahlung verbuchen (Kassenwart)
Ein Tippen auf ein Mitglied oder ein Feld der Tabelle öffnet eine neue Einnahme, bereits ausgefüllt mit Kategorie **Mitgliedsbeitrag**, dem Mitglied, dem Quartal und dem noch offenen Betrag. Nur noch Konto und Datum prüfen und speichern.

Ist der Beitrag schon bezahlt, zeigt ein Tippen stattdessen die zugehörigen Zahlungen; von dort lässt sich jede Buchung öffnen.

---

## 7. Buchungen

Die vollständige Liste aller Buchungen, neueste zuerst, gruppiert nach Monat mit dem Monatssaldo.

### Filter
Die Filter stehen als runde Chips in einer Zeile über der Liste. Jeder Chip zeigt die aktuelle Wahl („Alle Quartale“, „Platzmiete“ …); ein Tipp öffnet die Auswahl. Aktive Filter sind bordeauxrot hervorgehoben, daneben erscheint **Zurücksetzen**. Auf dem Handy lässt sich die Zeile seitlich wischen, der rechte Rand blendet aus.

| Filter | Auswahl |
|---|---|
| Quartal | Alle Quartale oder ein bestimmtes |
| Kategorie | Alle Kategorien, jede Einnahme- und Ausgabekategorie sowie „Umbuchung“ |
| Konto | Beide Konten, Bankkonto, PayPal (eine Umbuchung erscheint bei beiden Konten) |
| Beleg | Mit und ohne Beleg, Mit Beleg, Ohne Beleg (nur Ausgaben) |

Beim Kassenwart stehen über den Filtern die Knöpfe. **Ausgabe** und **Einnahme** sind als Knöpfe hervorgehoben; **Import**, **CSV** und (auf dem Computer) **Umbuchung** stehen als schlichte Textknöpfe daneben, weil sie seltener gebraucht werden.

Darunter steht in einer Zeile, wie viele Buchungen die Auswahl hat und wie viel davon Einnahmen und Ausgaben sind („2 Buchungen · Einnahmen 30,00 € · Ausgaben 120,00 €“).

### Darstellung einer Buchung
- Symbol: Pfeil nach unten (Einnahme, grün), Pfeil nach oben (Ausgabe, grau), Doppelpfeil (Umbuchung)
- Beschreibung, bei Beleg mit Büroklammer
- Unterzeile, das Wichtigste zuerst (auf dem Handy wird sie am Ende abgeschnitten):
  - Beitrag: Datum · Mitglied · Quartal · „auf“ Konto, z. B. „10.01. · Muster, Anton · Q1 2027 · auf Bankkonto“
  - Ausgabe: Datum · „an“ Empfänger · Kategorie · „von“ Konto, z. B. „01.02. · an UHC · Platzmiete · von Bankkonto“
  - andere Einnahme: Datum · Kategorie · „auf“ Konto
  - Umbuchung: Datum · Konto → Konto
- Betrag mit **+** (grün) oder **−** (in normaler Schriftfarbe)

Der Kassenwart öffnet eine Buchung zum Bearbeiten. Prinzen öffnen Buchungen mit Beleg, um den Beleg zu sehen.

### Neue Buchung / Buchung bearbeiten

Oben wählt man die Art: **Einnahme · Ausgabe · Umbuchung**. Darunter steht der Betrag in großer Schrift.

| Feld | Einnahme | Ausgabe | Umbuchung |
|---|---|---|---|
| Betrag | Pflicht | Pflicht | Pflicht |
| Beschreibung | Pflicht (bei Mitgliedsbeitrag freiwillig) | Pflicht | Pflicht |
| An wen (Empfänger) | – | **Pflicht** | – |
| Konto | „Auf Konto“ | „Von Konto“ | „Konto“ (von) |
| Auf Konto | – | – | Pflicht, muss ein anderes Konto sein |
| Kategorie | Pflicht | Pflicht | – (automatisch „Umbuchung“) |
| Datum | Pflicht, nicht vor dem Start | Pflicht | Pflicht |
| Mitglied, Für Quartal | nur bei Mitgliedsbeitrag | – | – |
| Belege | freiwillig | freiwillig | – |

**Kategorien für Einnahmen:** Mitgliedsbeitrag · Herbst Cup · Spende · Sonstige Einnahme

**Kategorien für Ausgaben:** Platzmiete · Heimspiele · Schiedsrichter · Trainer · Sixpack Liga · Herbst Cup · Turniere & Reisen · Sonstige Ausgabe

**Hilfen beim Erfassen**
- Beträge mit Komma oder Punkt, z. B. `45,50` oder `45.50`
- Der Empfänger schlägt bereits verwendete Empfänger vor
- Bleibt bei einem Mitgliedsbeitrag die Beschreibung leer, entsteht automatisch „Beitrag Anton Muster · Q1 2027“
- **Nachzahlungen:** Bei einem neuen Mitgliedsbeitrag ist als „Für Quartal“ das **älteste noch nicht bezahlte Quartal** des Mitglieds vorgewählt, nicht das laufende, und als Betrag dessen Rest. Zahlt Jan-Ole im Mai den Beitrag für Q1, steht Q1 also schon richtig da; nach dem Speichern ist Q1 rückwirkend „✓ bezahlt“. Wechselt man das Mitglied, folgen Quartal und Betrag; hat man eines davon selbst geändert, bleibt es. In der Auswahl steht bei jedem Quartal sein Stand („Q1 2027 · offen“, „· 20,00 € offen“, „· bezahlt“, „· nicht pflichtig“), darunter alle offenen Quartale („Offen: Q1 2027, Q2 2027“). Ist nichts offen, ist das nächste künftige Quartal vorgewählt (Vorauszahlung).
- Ein Datum vor dem Start lehnt die App ab: „Frühere Beträge gehören in den Anfangsstand.“

**Löschen:** „Löschen“ entfernt die Buchung sofort, ohne Rückfrage. 6 Sekunden lang lässt sie sich mit **„Rückgängig“** wiederherstellen. Erst danach werden ihre Belege endgültig gelöscht.

### Kontoauszug importieren (Kassenwart)

Statt jede Zahlung abzutippen, liest die App die Umsätze aus dem Online-Banking oder von PayPal ein.

1. Umsätze als **CSV** exportieren:
   - **Bank:** im Online-Banking bei den Umsätzen „Export“ → CSV (z. B. Haspa/Sparkasse „CSV-CAMT“ oder „CSV-MT940“; Volksbank, DKB, ING, comdirect, N26 funktionieren ebenso)
   - **PayPal:** Aktivitäten → Kontoauszüge → Aktivitätsdownload → CSV
2. **Buchungen → Import** → „CSV-Datei wählen“
3. Die App erkennt Konto, Spalten und Zeichensatz selbst. Unter „Erkannte Spalten prüfen“ lassen sich Datum, Betrag, Name und Verwendungszweck von Hand zuordnen.
4. Jeder Umsatz bekommt einen Vorschlag unter **„Buchen als“**; jeder Vorschlag lässt sich ändern:

| Umsatz | Vorschlag |
|---|---|
| Eingang, Name oder Verwendungszweck passt eindeutig zu einem Mitglied | **Beitrag von** diesem Mitglied |
| Ausgang mit Stichwort (Platz, Schiri, Trainer, Sixpack, Herbst Cup, Turnier …) | **Ausgabe** in dieser Kategorie, Empfänger = Name |
| PayPal auf dem Bankauszug, Bankgutschrift im PayPal-Auszug | **Umbuchung** zwischen den Konten |
| schon in der Kasse | „schon gebucht“, nicht buchen |
| vor dem Kassenstart | „vor Kassenstart“, gesperrt |
| alles andere | nicht buchen |

5. **„n Buchungen anlegen“** bucht nur, was ausgewählt ist.

**Beiträge auf Quartale verteilen:** Steht im Verwendungszweck ein Quartal („Q2 2027“, „Q2/27“, „2. Quartal 2027“), beginnt die Verteilung dort, sonst beim ältesten offenen Quartal des Mitglieds. Der Betrag füllt Quartal für Quartal auf, mit dem jeweils gültigen Beitrag; 90 € bei 30 € Beitrag werden also drei Buchungen. Die Vorschau zeigt die Aufteilung, z. B. „→ Q1 2027 30,00 €, Q2 2027 30,00 €“.

**Doppelte erkennen:** Jede importierte Buchung merkt sich ihren Umsatz. Ein zweiter Import derselben Datei bucht nichts doppelt. Auch von Hand erfasste Buchungen mit gleichem Konto, Datum und Betrag gelten als „schon gebucht“, Umbuchungen mit gleichem Betrag innerhalb von 5 Tagen ebenfalls. So wird eine Umbuchung nicht doppelt gezählt, wenn sie im Bank- und im PayPal-Auszug auftaucht.

**Übersprungen** werden leere, ausstehende, stornierte und abgelehnte Umsätze. Höchstens 500 Umsätze und 5 MB pro Datei.

### CSV-Export (Kassenwart)
„CSV“ speichert die **aktuell gefilterte** Liste als Datei `kasse-wesselbleker-prinzen-JJJJ-MM-TT.csv`.
- Trennzeichen Semikolon, Dezimalkomma, UTF-8 mit BOM: öffnet sich direkt korrekt in Excel und Numbers
- Spalten: Datum · Art · Kategorie · Konto · Nach Konto · Mitglied · Quartal · Empfänger · Betrag · Beschreibung
- Ausgaben haben ein negatives Vorzeichen
- Älteste Buchung zuerst

---

## 8. Belege

Zu jeder Einnahme und Ausgabe lassen sich bis zu **5 Belege** hinterlegen.

- **Erlaubt:** Fotos (JPG, PNG, WebP, GIF, HEIC vom iPhone) und PDF
- **Fotos werden verkleinert** auf höchstens 2000 Pixel Kantenlänge und als JPEG gespeichert. Das spart Platz, und der Beleg bleibt gut lesbar.
- **PDFs** werden unverändert gespeichert, höchstens 32 MB pro Datei.
- Das Hochladen beginnt sofort nach der Auswahl. Wird das Formular ohne Speichern geschlossen, werden die neu hochgeladenen Belege wieder gelöscht.
- Ein Beleg lässt sich mit **×** entfernen; endgültig gelöscht wird er erst beim Speichern.
- Wird eine Buchung zur Umbuchung geändert oder gelöscht, werden ihre Belege mit gelöscht.
- Ein Tippen auf ein Vorschaubild öffnet den Beleg in voller Größe in einem neuen Tab.

Prinzen sehen Belege in einem eigenen Blatt, wenn sie eine Buchung mit Büroklammer antippen. Hochladen kann nur der Kassenwart.

---

## 9. Mitglieder

### Liste
Sortiert nach **Nachname, dann Vorname**, angezeigt als „Nachname, Vorname“.

Pro Mitglied:
- Kreis mit den **Initialen** (Vorname + Nachname, z. B. „AB“); wer eine **Trikotnummer** hat, bekommt sie als kleines bordeauxrotes Abzeichen unten rechts am Kreis. Derselbe Kreis steht überall, wo Mitglieder aufgelistet sind (Übersicht, Beiträge, Mitglieder, Geburtstage).
- Geburtstag: beim Kassenwart „geb. 14.03.1975“, bei den Prinzen nur „Geburtstag 14.03.“; dazu Eintritts- bzw. Austrittsstatus
- Telefonnummer in einer eigenen Zeile (nur beim Kassenwart)
- Rechts, was dieses Mitglied noch schuldet: die Summe aller fälligen, nicht bezahlten Beiträge in Orange mit „offen“, sonst grün „✓ nichts offen“. Künftige Quartale zählen nicht mit. Die einzelnen Quartale stehen in der Ansicht **Beiträge**.

### Nächste Geburtstage
Eine eigene Karte zeigt alle Geburtstage der nächsten 60 Tage mit „heute“, „morgen“ oder „in n Tagen“; der Kassenwart sieht zusätzlich das neue Alter. Ausgetretene Mitglieder erscheinen dort nicht. Wer am 29. Februar Geburtstag hat, erscheint in anderen Jahren am 28. Februar.

### Mitglied anlegen oder bearbeiten (Kassenwart)

| Feld | Regeln |
|---|---|
| Vorname | Pflicht, höchstens 40 Zeichen |
| Nachname | Pflicht, höchstens 40 Zeichen |
| Trikotnummer | Freiwillig, 1 bis 3 Ziffern. Ist die Nummer schon vergeben, warnt die App; ein zweites Tippen auf „Speichern“ übernimmt sie trotzdem. |
| Geburtsdatum | Freiwillig, zwischen 1930 und heute. Nur der Kassenwart sieht das Jahr. |
| Telefonnummer | Freiwillig, Ziffern, Leerzeichen, `+ / - ( )`. Nur der Kassenwart sieht sie. |
| Zahlt ab | Erstes beitragspflichtiges Quartal |
| Zahlt bis | „weiterhin aktiv“ oder das letzte beitragspflichtige Quartal |

**Austritt:** Statt ein Mitglied zu löschen, „Zahlt bis“ auf das letzte Quartal setzen. So bleiben alle bisherigen Beiträge zugeordnet, und danach entstehen keine offenen Beiträge mehr. Hat ein Mitglied Buchungen, warnt die App vor dem Löschen. Ohne Buchungen wird sofort gelöscht; „Rückgängig“ stellt das Mitglied samt persönlicher Daten wieder her.

### Mehrere auf einmal anlegen
Eine Zeile pro Mitglied, im Format **`Nachname, Vorname`**, z. B.

```
Muster, Anton
Beispiel, Jan-Ole
```

Ohne Komma wird das letzte Wort als Nachname gelesen: `Lisa Marie Testfrau` → Vorname „Lisa Marie“, Nachname „Testfrau“. Alle so angelegten Mitglieder zahlen ab dem Startquartal; Abweichungen stellt man danach pro Person ein.

### Ansicht für Prinzen
Prinzen sehen beim Antippen eines Mitglieds „Vorname Nachname“ mit Trikotnummer, Geburtstag (Tag und Monat) und Beitragszeitraum. Geburtsjahr und Telefonnummer sehen sie nicht.

---

## 10. Zahlungserinnerung

Erreichbar über **Übersicht → Wer muss noch zahlen? → Mitglied antippen** (nur Kassenwart).

Das Blatt zeigt:
1. Jedes offene Quartal mit Betrag und „nicht bezahlt“ oder „teilweise bezahlt“, jeweils mit Knopf **„Verbuchen“** für den Fall, dass das Geld inzwischen da ist
2. Einen fertigen Nachrichtentext, der vor dem Kopieren noch geändert werden kann
3. **„Text kopieren“**, um ihn in WhatsApp, Signal oder eine E-Mail einzufügen

Beispieltext:

```
Hallo Anton,

kurze Erinnerung aus der Mannschaftskasse der Wesselbleker Prinzen:
Dein Beitrag für Q1 2027 über 30,00 € ist noch offen.

Bitte zahle 30,00 € per Überweisung an Max Mustermann, IBAN DE12 3456 7890 1234 5678 90,
Verwendungszweck „Beitrag Anton Muster Q1 2027“ oder per PayPal an paypal.me/beispiel.

Danke dir!
Dein Kassenwart
```

- Anrede mit dem **Vornamen**
- Bei mehreren offenen Quartalen eine Aufzählung mit Gesamtsumme
- Zahlungswege nur, wenn sie in den Einstellungen hinterlegt sind; sonst erscheint ein Hinweis mit Knopf „Zu den Einstellungen“
- Unterschrift aus den Einstellungen, sonst „Dein Kassenwart“

Die App verschickt nichts selbst. Der Text wird nur kopiert.

---

## 11. Kassenbericht

Der Jahresbericht für die Kassenprüfung oder die Mannschaftsversammlung.

- **Jahresauswahl** ab dem Startjahr bis zum aktuellen Jahr
- Für ein laufendes Jahr heißt der Bericht **„Zwischenstand vom …“**, für ein abgeschlossenes Jahr **„Geschäftsjahr“**

### Inhalt
| Abschnitt | Inhalt |
|---|---|
| Bestände | Anfangsbestand (am Starttag bzw. 1. Januar) und Endbestand (31.12. bzw. aktuell), jeweils mit Bankkonto und PayPal |
| Einnahmen | Summen pro Kategorie und Gesamtsumme |
| Ausgaben | Summen pro Kategorie, Gesamtsumme, „n von m belegt“ |
| Größte Empfänger | Die 8 Empfänger mit den höchsten Ausgaben, als eigene Karte. Auf dem Desktop steht sie links unter den Einnahmen, rechts daneben die Ausgaben, damit beide Spalten gleich hoch sind; auf dem Handy nach den Ausgaben |
| Ergebnis | Einnahmen minus Ausgaben |
| Mitgliedsbeiträge | Eingegangen gegenüber fällig (nur Quartale, die schon begonnen haben), offene Beiträge **je Person zusammengefasst** („Beispiel, Jan-Ole · Q1 2027, Q2 2027 · 60,00 €“), auch im Text und in der Druckfassung |

Umbuchungen zählen weder als Einnahme noch als Ausgabe; sie verschieben nur Geld zwischen den Konten.

### Weitergeben
- **„Als Text kopieren“** (alle): Der Bericht als schlichter Text, z. B. für eine Nachricht
- **„Zum Drucken speichern“** (Kassenwart): Speichert `kassenbericht-JJJJ-wesselbleker-prinzen.html`. Die Datei im Browser öffnen und drucken oder als PDF sichern. Sie enthält unten Unterschriftenzeilen für **Kassenwart** und **Kassenprüfer**.

---

## 12. Einstellungen

Nur für den Kassenwart. Auf dem Handy unter **„Mehr“**.

- **Mitglieder verwalten:** Sprung in die Mitgliederliste
- **Grunddaten:** Mannschaftsname, Beitrag pro Quartal, Startquartal, beide Anfangsstände
- **Beitrag ändern:** Das Feld zeigt den Beitrag des aktuellen Quartals. Sobald ein anderer Betrag eingetragen wird, erscheint **„Neuer Beitrag gilt ab“** mit den kommenden Quartalen. Wählbar ist frühestens das nächste Quartal, das noch nicht begonnen hat (vor dem Start der Kasse: das Startquartal).
- **Beitragsverlauf:** Gibt es mehr als einen Beitrag, listet die App alle Stufen mit „gilt jetzt“, „geplant“ oder „frühere Quartale“. Eine geplante Änderung lässt sich mit **„Entfernen“** zurücknehmen.
- **Zahlungsdaten für Erinnerungen:**
  - IBAN (wird auf Plausibilität geprüft und in Vierergruppen angezeigt)
  - Kontoinhaber
  - PayPal (E-Mail oder paypal.me-Link)
  - Unterschrift
- **Lesezugriff für Prinzen:** Kurzanleitung zum Teilen

> Eine Beitragsänderung wirkt **nie rückwirkend.** Begonnene und vergangene Quartale behalten ihren Beitrag; Status, offene Beträge und Kassenbericht bleiben für sie unverändert. Wird für dasselbe oder ein früheres künftiges Quartal erneut geändert, ersetzt die neue Änderung alle später geplanten.
>
> Beispiel: Beitrag 30 €, im Mai 2027 auf 35 € ab Q3 2027 geändert. Q1 und Q2 2027 bleiben bei 30 €, ab Q3 2027 sind 35 € fällig. Wer für Q3 schon 30 € gezahlt hat, steht dort mit „30,00 € von 35,00 €“.

---

## 13. Rechenregeln

**Beträge** stehen überall im deutschen Format mit zwei Nachkommastellen („1.325,00 €“). Negative Beträge bekommen ein echtes Minuszeichen („−145,00 €“), damit Plus und Minus gleich breit sind und Spalten bündig stehen. Nur der CSV-Export nutzt das normale Minus, damit Tabellenprogramme die Zahl erkennen.

**Quartale**
Q1 = Januar bis März, Q2 = April bis Juni, Q3 = Juli bis September, Q4 = Oktober bis Dezember. Angezeigt werden alle Quartale vom Startquartal bis mindestens drei Quartale danach, später bis zum aktuellen Quartal.

**Kassenstand je Konto**
```
Anfangsstand
+ Einnahmen auf dieses Konto
− Ausgaben von diesem Konto
− Umbuchungen von diesem Konto
+ Umbuchungen auf dieses Konto
```

**Fälligkeit**
Ein Beitrag ist ab dem ersten Tag seines Quartals fällig.

**Beitragspflicht**
Ein Mitglied zahlt für ein Quartal, wenn das Quartal zwischen „Zahlt ab“ und „Zahlt bis“ liegt (beide eingeschlossen).

**Beitrag eines Quartals**
Der Beitrag aus dem Beitragsverlauf, dessen „ab“-Quartal zuletzt vor oder in diesem Quartal liegt. Übersicht, Beiträge, Erinnerungen und Kassenbericht rechnen immer mit dem Beitrag des jeweiligen Quartals.

**Bezahlt**
Summe aller Einnahmen der Kategorie Mitgliedsbeitrag für dieses Mitglied und dieses Quartal. Mehrere Teilzahlungen werden addiert. Entscheidend ist das Feld „Für Quartal“, nicht das Buchungsdatum. Eine Zahlung im März für Q2 zählt also für Q2, und eine verspätete Zahlung im August für Q1 macht Q1 rückwirkend bezahlt. Im Kassenstand und in den Quartalsauswertungen zählt dagegen das Buchungsdatum, also der Tag, an dem das Geld tatsächlich kam.

**Offen**
Beitrag des Quartals minus bezahlt, für jedes fällige und beitragspflichtige Quartal, sofern größer als 0.

**Quartalsauswertungen** (Übersicht, Verlauf, Filter)
Richten sich nach dem Buchungsdatum.

**Beträge**
Werden intern in Cent als ganze Zahlen gespeichert. Dadurch gibt es keine Rundungsfehler.

---

## 14. Datenmodell

Die Daten liegen im Speicher der Seite auf claude.ai, in vier Sammlungen. Lesen dürfen alle Eingeladenen, schreiben nur der Kassenwart; `private` darf nur der Kassenwart lesen.

### `settings/main`
| Feld | Typ | Beispiel |
|---|---|---|
| teamName | Text | „Wesselbleker Prinzen“ |
| fee | Cent | 3000 (Beitrag der ersten Stufe; Kassen ohne Verlauf nutzen nur dieses Feld) |
| feeHistory | Liste von `{from, fee}` | `[{from:"2027-Q1", fee:3000}, {from:"2027-Q3", fee:3500}]` |
| startQuarter | Quartal | „2027-Q1“ |
| openingBank, openingPaypal | Cent | 125000 |
| payHolder, payIban, payPaypal, signName | Text | |
| updated | Zeitstempel | |

### `members/<id>`
| Feld | Typ | Bemerkung |
|---|---|---|
| firstName, lastName | Text | maßgeblich |
| name | Text | „Nachname, Vorname“, für Anzeige und Sortierung |
| joinQuarter | Quartal | „2027-Q1“ |
| leaveQuarter | Quartal oder leer | |
| jersey | Zahl oder leer | |
| birthday | „MM-TT“ oder leer | „03-14“, nur für die Geburtstagsliste |
| created | Zeitstempel | |

### `private/<mitgliedId>` (nur Kassenwart)
| Feld | Typ | Beispiel |
|---|---|---|
| birthDate | Datum oder leer | „1975-03-14“ |
| phone | Text oder leer | „0171 2345678“ |

### `tx/<id>` (Buchungen)
| Feld | Typ | Bemerkung |
|---|---|---|
| type | `in` / `out` / `transfer` | |
| amount | Cent | immer positiv |
| date | Datum | „2027-02-15“ |
| account | `bank` / `paypal` | bei Umbuchung: Quellkonto |
| toAccount | `bank` / `paypal` | nur Umbuchung |
| category | Text | bei Umbuchung „Umbuchung“ |
| note | Text | Beschreibung, max. 140 Zeichen |
| payee | Text | Empfänger, nur Ausgaben |
| memberId, quarter | Text | nur Mitgliedsbeitrag |
| receipts | Liste von `{id, type, name}` | Belege |
| importRef | Text | nur importierte Buchungen: Schlüssel des Umsatzes, verhindert doppelten Import |
| created | Zeitstempel | Reihenfolge bei gleichem Datum |

Belege selbst liegen im Dateispeicher der Seite und werden über ihre `id` angesprochen.

---

## 15. Technik

- **Zwei Speicher-Anbindungen** mit derselben Schnittstelle: `src/js/backend/claude.js` (claude.ai) und `src/js/backend/supabase.js` (Supabase). Das Build-Skript setzt je nach Variante die passende ein; der übrige Code ist für beide gleich.
- **Speicherregeln (claude.ai):** `{ path: "", read: "view", write: "owner" }` und `{ path: "private", read: "owner", write: "owner" }`. Für Prinzen existiert `private` schlicht nicht.
- **Quellcode aufgeteilt** in SCSS-Teildateien und JavaScript-Module (`src/`), ohne Frameworks
- **Ein Build-Schritt** (Sass + esbuild) fügt alles zu einer einzigen HTML-Datei zusammen (`dist/mannschaftskasse.html`), die als Artifact veröffentlicht wird
- **Gehostet als Artifact auf claude.ai.** Die Seite nutzt vier Fähigkeiten der Plattform:

| Fähigkeit | Zweck |
|---|---|
| `db` | Gemeinsamer Speicher für Einstellungen, Mitglieder und Buchungen, mit Live-Aktualisierung |
| `user` | Erkennt, ob der Betrachter der Besitzer (Kassenwart) ist |
| `assets` | Speicher für Belege (Fotos und PDFs) |
| `downloads` | Speichern von CSV und Kassenbericht |

- **Schriften:** Outfit (Überschriften, Beträge) und Inter (Text) von Google Fonts; Beträge mit gleich breiten Ziffern
- **Farben:** Standard ist das dunkle Design, unabhängig von der Geräteeinstellung: fast schwarzer Grund `#0f0a0c`, Weinrot `#a60a43` für Kassenstand und Aktionen, Gold `#f0c86a` als Akzent. Der Schalter in der Kopfzeile stellt auf das helle Design um (Weinrot `#8c0b3b`, Gold `#e8b64a`); die Wahl wird pro Gerät gespeichert. Alle Farben als Variablen in `_tokens.scss`. Der exportierte Kassenbericht ist immer hell, weil er gedruckt wird. Grün steht für Einnahmen und Bezahltes. Orange ist für das reserviert, worum sich der Kassenwart kümmern muss: offene Beiträge und Fehler. Ausgaben sind ein normaler Vorgang und stehen deshalb in normaler Schriftfarbe mit Minuszeichen.
- **Beschriftungen:** in normaler Schreibweise statt gesperrter Großbuchstaben („Kassenstand“, „Aktuelles Quartal“, Monatsüberschriften, Tabellenköpfe). Auf dem Computer nutzen beide Zeilen der Übersicht dasselbe Spaltenraster, damit die Karten untereinander fluchten; in den Kennzahl-Kacheln stehen die Beträge auf einer Höhe, auch wenn eine Beschriftung umbricht.
- **Bewegung:** Federphysik nach Apples Gestaltungsrichtlinien. Das Blatt folgt dem Finger, übernimmt beim Loslassen dessen Geschwindigkeit und lässt sich jederzeit unterbrechen.
- **Ladeverhalten:** Ist der Speicher nach 10 Sekunden nicht erreichbar, erscheint ein Hinweis; die Seite versucht es weiter.
- **Sicherheit:** Alle Inhalte werden als Text eingefügt, nie als HTML. Im exportierten Bericht werden Sonderzeichen maskiert.

### Projektaufbau

```
src/
├── index.html                 HTML-Gerüst mit Platzhaltern für CSS und JS
├── styles/
│   ├── main.scss              Einstieg; Reihenfolge der @use = Kaskade
│   ├── _breakpoints.scss      Umbruchpunkte ($bp-desk 1000px, $bp-small 420px)
│   ├── _tokens.scss           Farben (dunkel und hell) und Schriften
│   ├── _base.scss             Reset, Typografie, Seitenrand
│   ├── _appbar.scss           Kopfzeile
│   ├── _bottomnav.scss        Leiste unten und Plus-Knopf
│   ├── _cards.scss            Karten, Kassenstand, Kennzahlen, Balken
│   ├── _lists.scss            Listen
│   ├── _pills.scss            Status-Pillen
│   ├── _chips.scss            Quartals- und Jahresauswahl
│   ├── _tables.scss           Tabellen und Beitragsmatrix
│   ├── _buttons.scss          Knöpfe, Fokus, Filter
│   ├── _receipts.scss         Beleg-Vorschauen
│   ├── _forms.scss            Formularfelder
│   ├── _sheet.scss            Blatt (Dialog)
│   ├── _feedback.scss         Druck-Rückmeldung, Fehler, Toast
│   ├── _desktop.scss          Ab Tablet/Desktop
│   └── _a11y.scss             Kleine Handys, Bewegung/Transparenz/Kontrast reduzieren
└── js/
    ├── main.js                Einstieg: Start, Rolle erkennen, Daten abonnieren
    ├── backend/
    │   ├── claude.js          Speicher von claude.ai
    │   └── supabase.js        Supabase: Datenbank, Live-Aktualisierung, Anmeldung, Belege, Zugriffsliste
    ├── core/
    │   ├── constants.js       Konten, Kategorien, Monate
    │   ├── format.js          Geld, Datum, Quartale
    │   ├── state.js           Ansichten, App-Zustand, Toast
    │   ├── calc.js            Salden, Fälligkeit, offene Beiträge, Beitragsverlauf
    │   ├── names.js           Vor- und Nachname
    │   ├── private.js         Geburtsdatum und Telefon (nur Kassenwart)
    │   ├── undo.js            Löschen mit Rückgängig
    │   ├── flash.js           Zeile nach „Rückgängig“ kurz hervorheben
    │   └── bankcsv.js         Kontoauszug-Parser (Bank und PayPal)
    ├── ui/
    │   ├── dom.js             Element-Baukasten h(), Symbole
    │   └── sheet.js           Blatt mit Federphysik
    ├── app/
    │   ├── router.js          Navigation und Rendern
    │   ├── theme.js           Schalter hell/dunkel
    │   └── export.js          CSV-Export
    ├── views/                 overview, dues, transactions, members, settings, report
    └── dialogs/               transaction-form, receipts, member-form, member-detail, reminder, import

supabase/
├── migrations/                Datenbank der Pages-Variante, in Reihenfolge ausführen
│   ├── 20261214000000_grundschema.sql            Tabellen, Zugriffsregeln, Beleg-Speicher
│   ├── 20261216000000_protokoll_und_regeln.sql   Änderungsprotokoll, Zeitstempel, Regeln überarbeitet
│   ├── 20261217000000_rollen_ueber_benutzer_id.sql  Rolle hängt am Konto statt an der E-Mail-Adresse
│   └── 20261217100000_kassenwart_mit_code.sql       Kassenwart nur mit Code aus der Authenticator-App
└── konten.sql                 Rollen der beiden Konten (Kassenwart-Adresse vor dem Ausführen eintragen)
config/
└── supabase.json              Supabase-Adresse und öffentlicher Schlüssel (für die Pages-Variante)

tests/
├── unit/                      Node-Tests: Parser, Beträge, Quartale, Beitragsverlauf, Salden
│   └── core.test.mjs          Datumslogik mit fester Uhr (10.05.2027): Fälligkeit, Ein- und Austritt,
│                              offene Beiträge, Formate, Namen, private Daten
├── db/                        Zugriffsregeln der Supabase-Datenbank, in PGlite (Postgres in Node, ohne Docker)
│   ├── supabase-stub.sql      Nachbau von Rollen, auth und storage aus Supabase
│   └── rules.test.mjs         Wer was lesen und schreiben darf, Protokoll, Zeitstempel
├── e2e/                       Browser-Tests (Playwright) auf Handy- und Desktop-Breite
│   ├── mock.js                Ersatz für den claude.ai-Speicher, mit denselben Zugriffsregeln
│   ├── responsive.spec.js     Alle Ansichten in 320, 360, 768, 844 (quer), 1000 und 1600 px: nichts ragt
│   │                          seitlich heraus, Kopfzeile ohne Überlappung, passende Navigation;
│   │                          Schalter hell/dunkel
│   ├── flows.spec.js          Abläufe von Anfang bis Ende: Beitrag verbuchen, Umbuchung, Bearbeiten,
│   │                          Eingabeprüfung, CSV-Export, Austritt, Leserechte der Prinzen
│   ├── pages.spec.js          Pages-Variante gegen einen nachgebildeten Supabase-Server
│   └── fixtures.js            Testdaten; „heute“ ist im Test der 10.05.2027
└── fixtures/                  Beispiel-Kontoauszüge (Sparkasse in Windows-1252, PayPal)
```

### Bauen

Voraussetzung: Node.js 26 oder neuer (`.nvmrc`, `engines` in `package.json`; auch alle GitHub-Workflows laufen mit Node 26), für die Browser-Tests Google Chrome.

```bash
npm install        # einmalig: Sass und esbuild
npm run build        # claude.ai-Variante: dist/mannschaftskasse.html
npm run build:pages  # Pages-Variante:    dist-pages/index.html
npm run watch        # claude.ai-Variante bei jeder Änderung neu bauen
npm test             # beide Varianten bauen, dann alle Unit- und Browser-Tests
npm run test:unit    # nur die schnellen Node-Tests
npm run test:db      # nur die Zugriffsregeln der Supabase-Datenbank
npm run test:e2e     # nur die Browser-Tests (braucht Google Chrome)
```

Die Unit-Tests stellen die Uhr fest auf den 10. Mai 2027 und prüfen damit alles, was vom Datum abhängt: welche Quartale fällig sind, Ein- und Austritt, Teil- und Überzahlungen, die Reihenfolge der Schuldner, ab wann eine Beitragsänderung gilt. Die Browser-Tests prüfen alle Ansichten für Kassenwart und Prinz, Buchungen erfassen, bearbeiten und löschen mit Rückgängig, Umbuchungen (Gesamtstand bleibt gleich), Beiträge direkt aus der Beitragsansicht verbuchen, die Eingabeprüfung im Formular, den CSV-Export (Spalten, Vorzeichen, Anführungszeichen, Filter), den Austritt eines Mitglieds, dass Prinzen nur Belege ansehen und nichts bearbeiten können, Beitragsänderungen nur für die Zukunft, den Datenschutz bei Mitgliedern, den Import von Sparkassen- und PayPal-Auszügen und den Schalter hell/dunkel (Standard dunkel, Wahl bleibt nach dem Neuladen). Für die Pages-Variante prüfen sie Anmeldung mit Passwort (auch falsches Passwort), Code-Abfrage und Einrichtung für den Kassenwart (auch falscher Code), Konto ohne Rolle, Passwortwechsel, Lesen und Schreiben über Supabase und dass Prinzen keine privaten Daten bekommen. Die Datenbank-Tests spielen alle Migrationen zweimal in ein echtes Postgres (PGlite) ein und prüfen dort die Regeln für Anonyme, Fremde, Prinz und Kassenwart (mit und ohne Code), das Änderungsprotokoll und die Zeitstempel. Supabase selbst ist dabei nachgebaut (`tests/db/supabase-stub.sql`); Anmeldung, Realtime und der echte Speicherdienst sind nicht Teil dieser Tests. Auf GitHub laufen alle Tests bei jedem Push automatisch (`.github/workflows/test.yml`).

`dist/` und `dist-pages/` sind nicht im Repository; die Dateien entstehen beim Bauen.

### Versionen

Die Kasse nutzt [SemVer](https://semver.org/lang/de/) (`MAJOR.MINOR.PATCH`). Maßgeblich ist `version` in `package.json`; die Nummer steht in der Fußzeile der App, zusammen mit dem Zeitpunkt, zu dem dieser Stand gebaut wurde („Version 1.5.0 · 21.12.2026, 21:30 Uhr“).

| Stelle | Steigt bei | Beispiel |
|---|---|---|
| **MAJOR** | Änderungen, nach denen jemand handeln muss oder alte Daten nicht mehr passen: neues Datenformat ohne Übergang, Pflicht-Migration, entfernte Funktion | 1.4.2 → 2.0.0 |
| **MINOR** | neuen Funktionen, die Bestehendes weiter unterstützen | 1.4.2 → 1.5.0 |
| **PATCH** | Fehlerbehebungen und kleinen Verbesserungen ohne neue Funktion | 1.4.2 → 1.4.3 |

Reine Änderungen an Tests, README oder Workflows brauchen keine neue Version.

1. Änderungen in `CHANGELOG.md` unter „Unveröffentlicht“ eintragen und alles committen.
2. `npm version patch` (oder `minor`, `major`): erhöht die Nummer, setzt sie mit Datum ins `CHANGELOG.md` und legt Commit und Tag (`v1.5.0`) an. Steht unter „Unveröffentlicht“ nichts, bricht der Befehl ab. Dann mit `git checkout package.json package-lock.json` zurücksetzen.
3. `git push --follow-tags`: Nach grünen Tests geht die Version auf GitHub Pages online.

### Skills für Claude Code
`skills-lock.json` hält fest, welche Skills für Claude Code zum Projekt gehören, mit Quelle, Stand und Prüfsumme (derzeit `design-taste-frontend` aus `Leonxlnx/taste-skill`). Die Skill-Dateien selbst (`.agents/`, verlinkt nach `.claude/skills/`) sind rund 140 MB groß und deshalb nicht im Repository (`.gitignore`); sie werden nach dem Klonen anhand von `skills-lock.json` neu installiert.

### Lokal ansehen
`dist/mannschaftskasse.html` lässt sich im Browser öffnen, zeigt dort aber nur „Die Kassendaten sind in dieser Ansicht nicht erreichbar“. Der Speicher existiert nur auf claude.ai.

### Änderungen veröffentlichen
Nach `npm run build` wird `dist/mannschaftskasse.html` über Claude Code an dieselbe Adresse veröffentlicht. Die gespeicherten Daten bleiben dabei erhalten.

**Pages-Variante:** Jeder Push auf `main` startet die Tests (`test.yml`). Erst wenn **alle** grün sind (Unit, Datenbank, Browser), baut `pages.yml` genau diesen Stand und veröffentlicht ihn. Schlägt ein Test fehl, bleibt die bisherige Seite online.

**Schutz von `main`** (GitHub → Settings → Branches): kein Force-Push, kein Löschen; Pull Requests brauchen grüne Tests (`test`). Direkte Pushes der Repository-Admins bleiben möglich.

**Updates:** Dependabot (`.github/dependabot.yml`) schlägt montags gebündelte Updates für npm-Pakete und GitHub Actions als Pull Request vor; Sicherheitsupdates sofort. Zusammenführen, wenn die Tests grün sind.

---

## 16. Datenschutz

- **Nur der Kassenwart** sieht Geburtsdatum mit Jahr und Telefonnummer. Diese Angaben liegen in einem eigenen Bereich, den die Speicherregeln für alle anderen sperren; sie erreichen den Browser der Prinzen gar nicht.
- **Alle eingeladenen Prinzen sehen:** Beiträge jedes Einzelnen, offene Beträge, Trikotnummern, Geburtstage ohne Jahr, IBAN und PayPal-Adresse für Erinnerungen sowie alle Belege.
- Alle Angaben außer dem Namen sind freiwillig. Vor dem Eintragen sollte jedes Mitglied zustimmen.
- Importierte Kontoauszüge werden nicht gespeichert, nur die daraus angelegten Buchungen.
- Belege können persönliche Daten enthalten, z. B. Namen auf Quittungen.
- Wer aus dem Team ausscheidet, sollte über **Teilen** wieder aus der Liste der Eingeladenen entfernt werden.

---

## 17. Fehlermeldungen und Lösungen

| Meldung | Ursache und Lösung |
|---|---|
| „Die Kassendaten sind in dieser Ansicht nicht erreichbar …“ | Nicht angemeldet oder nicht eingeladen. Bei claude.ai anmelden und den Link des Kassenwarts öffnen. |
| „Die Kassendaten sind gerade nicht erreichbar …“ | Verbindungsproblem. Die Seite versucht es selbst weiter. |
| „Du hast keine Schreibrechte für diese Kasse.“ | Nur der Besitzer darf schreiben. |
| „Der Speicher der Kasse ist voll …“ | Alte Buchungen als CSV exportieren und dann löschen. |
| „Die Kasse beginnt am 01.01.2027 …“ | Das Datum liegt vor dem Start. Den Betrag im Anfangsstand berücksichtigen. |
| „Wähle zwei verschiedene Konten für die Umbuchung.“ | Von- und Auf-Konto sind gleich. |
| „Gib an, an wen die Ausgabe ging …“ | Bei Ausgaben ist der Empfänger Pflicht. |
| „Warte kurz, bis der Beleg hochgeladen ist.“ | Ein Beleg wird noch hochgeladen. |
| „Dieses Dateiformat geht nicht …“ | Nur Fotos und PDF sind erlaubt. |
| „Die Datei ist zu groß …“ | Höchstens 32 MB pro Datei. |
| „Der Speicher für Belege ist voll …“ | Alte Belege entfernen. |
| „Die Nummer 7 hat schon …“ | Trikotnummer doppelt. Ändern oder erneut auf Speichern tippen. |
| „Das letzte Beitragsquartal liegt vor dem ersten.“ | „Zahlt bis“ ist früher als „Zahlt ab“. |
| „In der Datei wurden keine Spalten für Datum und Betrag gefunden …“ | Keine CSV-Datei oder ein ungewöhnliches Format. Als CSV exportieren, nicht als PDF oder Excel. |
| „Die Datei ist größer als 5 MB …“ | Einen kürzeren Zeitraum exportieren. |
| „n von m Buchungen wurden angelegt …“ | Der Import wurde unterbrochen. „Erneut versuchen“ bucht nur den Rest; schon Angelegtes ist als „schon gebucht“ markiert. |
| „Kopieren ist hier nicht möglich.“ | Der Browser erlaubt kein Kopieren. Bei Erinnerungen wird der Text stattdessen markiert; dann manuell kopieren. |

---

## 18. Dateien

| Datei | Inhalt |
|---|---|
| `src/` | Quellcode: HTML-Gerüst, SCSS, JavaScript-Module |
| `assets/pages/` | Pages-Variante: UHC-Wappen, Favicon, App-Symbole, `manifest.webmanifest` |
| `src/js/app/install.js` | Hinweis bzw. Knopf „Als App aufs Handy legen“ |
| `build.mjs` | Build-Skript |
| `package.json` | Versionsnummer, Abhängigkeiten und Befehle (`build`, `watch`, `test`) |
| `CHANGELOG.md` | Was sich in welcher Version geändert hat |
| `scripts/changelog-version.mjs`, `.npmrc` | Helfer für `npm version` |
| `.nvmrc` | Node-Version (26) für nvm, fnm und ähnliche Werkzeuge |
| `skills-lock.json` | Skills für Claude Code (Dateien selbst nicht im Repository) |
| `tests/`, `playwright.config.js` | Unit- und Browser-Tests |
| `.github/workflows/test.yml` | Tests bei jedem Push auf GitHub |
| `supabase/migrations/`, `supabase/konten.sql` | Datenbank für die Pages-Variante |
| `config/supabase.json` | Supabase-Adresse und öffentlicher Schlüssel |
| `.github/workflows/pages.yml` | Veröffentlicht die Pages-Variante, sobald die Tests für einen Push auf `main` grün sind |
| `.github/dependabot.yml` | Wöchentliche Update-Vorschläge für npm und GitHub Actions |
| `.github/workflows/keepalive.yml` | Hält das Supabase-Projekt wach (Montag und Donnerstag) |
| `.github/workflows/backup.yml` | Verschlüsselte Sicherung aller Daten und Belege (sonntags) |
| `scripts/supabase-backup.mjs` | Sichern und Zurückspielen |
| `scripts/sicherung-*.sh` | Sicherung ver- und entschlüsseln |
| `dist/`, `dist-pages/` | Gebaute App (nicht im Repository) |
| `README.md` | Diese Beschreibung |

---

## 19. GitHub Pages mit Supabase

Die Pages-Variante ist eine normale Webseite. Daten, Anmeldung und Belege liegen in einem eigenen Supabase-Projekt.

### Einmalige Einrichtung

1. **Datenbank anlegen:** Im Supabase-Dashboard **SQL Editor → New query**. Nacheinander jede Datei aus `supabase/migrations/` einfügen und mit **Run** ausführen, in der Reihenfolge der Dateinamen. Zum Schluss, **erst nach Schritt 2**, `supabase/konten.sql`: dort `KASSENWART-EMAIL` durch die E-Mail-Adresse des Kassenwarts ersetzen, **Run**.
   Das legt die Tabellen `roles`, `docs` und `docs_history` an, außerdem die Zugriffsregeln, die Live-Aktualisierung und den nicht öffentlichen Beleg-Speicher `belege`, und ordnet den beiden Konten ihre Rolle zu. Die Kassenwart-Adresse steht bewusst nicht im Repository, weil es öffentlich ist. Einen Wechsel des Kassenwarts beschreibt der Kommentar am Ende von `konten.sql`.
   `konten.sql` sucht zu jeder Adresse das Konto aus Schritt 2 heraus und zeigt am Ende, ob das geklappt hat (`verknuepft`). Steht dort `false`, das Konto anlegen und `konten.sql` noch einmal ausführen.
   Alle Dateien lassen sich gefahrlos erneut ausführen, solange danach auch alle späteren Migrationen noch einmal laufen; eine ältere Datei allein würde frühere Regeln zurückbringen. **Neue Migration** (später hinzugekommene Datei): nur diese eine Datei im SQL Editor ausführen, dann ist die Datenbank auf dem Stand des Repositorys. Welche Migrationen schon drin sind, verrät der Kopfkommentar jeder Datei: was dort als „Neu“ steht, ist in der Datenbank zu sehen (z. B. die Tabelle `docs_history`).
2. **Konten anlegen:** **Authentication → Users → Add user → Create new user**, jeweils mit **Auto Confirm User**:
   - die E-Mail-Adresse des Kassenwarts mit einem eigenen, starken Passwort
   - `reader@uhc-prinzen.de` mit dem gemeinsamen Lesepasswort
   Danach unter **Authentication → Sign In / Providers** „Allow new users to sign up“ **ausschalten**, damit niemand weitere Konten anlegt. *Email* als Anmeldeweg muss aktiv bleiben.
3. **Zugang eintragen:** In **Project Settings → API** stehen die *Project URL* und der *publishable/anon key*. Beide in `config/supabase.json` eintragen:
   ```json
   { "url": "https://xxxx.supabase.co", "key": "sb_publishable_…" }
   ```
   Dieser Schlüssel ist dafür gedacht, in der Webseite zu stehen. Geschützt werden die Daten durch Anmeldung und Zugriffsregeln, nicht durch den Schlüssel. Den *secret/service_role key* niemals eintragen.
4. **Veröffentlichen:** Committen und auf `main` pushen. Der Workflow `pages.yml` baut die Seite und stellt sie auf GitHub Pages (Settings → Pages → Source: *GitHub Actions*).
5. **Erste Anmeldung:** Seite öffnen, mit dem Kassenwart-Konto anmelden. Danach führt die App wie gewohnt durch die Einrichtung der Kasse.

### Als App aufs Handy

Die Pages-Variante lässt sich wie eine App auf den Startbildschirm legen. Sie öffnet dann im Vollbild ohne Browserleiste, mit dem UHC-Wappen als Symbol und dem Namen „Prinzen-Kasse“.

| Gerät | So geht's |
|---|---|
| **iPhone / iPad** | Seite in **Safari** öffnen → unten **Teilen** (Quadrat mit Pfeil) → **Zum Home-Bildschirm** → **Hinzufügen** |
| **Android** | Seite in **Chrome** öffnen → unten auf der Seite **„Als App aufs Handy legen“** tippen, oder Menü ⋮ → **App installieren** / **Zum Startbildschirm hinzufügen** |

Unten auf der Seite steht ein passender Hinweis bzw. Knopf; in der installierten App verschwindet er. Nach dem Installieren meldet man sich in der App **einmal neu an**, weil sie (vor allem auf dem iPhone) ihre Anmeldung getrennt vom Browser speichert. Neue Versionen kommen automatisch: Die App lädt beim Öffnen immer die aktuelle Seite; offline funktioniert sie nicht, weil die Kassendaten von Supabase kommen.

Die App-Symbole entstehen aus dem großen Wappen: `icon-192.png` und `icon-512.png` (rund, transparent), `icon-maskable-512.png` (Android, Wappen auf Bordeaux im sicheren Bereich) und `apple-touch-icon.png` (iPhone, Bordeaux-Grund, weil iOS Transparenz schwarz füllt).

### Wie die Daten geschützt sind

| Wer | Darf |
|---|---|
| nicht angemeldet | nichts; die Seite zeigt nur die Anmeldung |
| anderes Konto ohne Rolle | nichts; „Noch nicht freigeschaltet“ |
| `reader@uhc-prinzen.de` (Prinz) | alles lesen außer Geburtsjahr und Telefonnummern (`private`), Belege ansehen; nichts ändern |
| Kassenwart-Konto, angemeldet mit Passwort **und Code** | alles lesen und ändern, Belege hochladen, eigenes Passwort ändern |
| Kassenwart-Konto, nur mit Passwort | nichts; die App fragt zuerst nach dem Code bzw. richtet ihn ein |

Diese Regeln gelten in der Datenbank selbst (Row Level Security) und für den Beleg-Speicher. Auch wer die Seite umgeht und Supabase direkt anfragt, bekommt nicht mehr. Belege werden über Links angezeigt, die eine Stunde gültig sind. `npm run test:db` prüft die Regeln bei jedem Push.

### Änderungsprotokoll

Jede Änderung an den Kassendaten (Buchung, Mitglied, Einstellungen, private Angaben) landet automatisch in der Tabelle `docs_history`: Zeitpunkt, Art (`insert`, `update`, `delete`), alter und neuer Stand und das Konto, das geändert hat. Das schreibt die Datenbank selbst. Die App muss nichts dafür tun und kann es nicht umgehen; niemand kann Einträge von Hand anlegen, ändern oder löschen. Lesen darf nur der Kassenwart.

So lässt sich nachvollziehen, wer wann was geändert hat, und ein versehentlich gelöschter Stand zwischen zwei Sicherungen wiederfinden.

**In der App (nur Kassenwart):**
- **Verlauf einer Buchung:** Buchung öffnen → **Verlauf**. Jeder Eintrag zeigt Zeit, Konto und was sich geändert hat („Betrag: 100,00 € → 120,00 €“). **Diesen Stand wiederherstellen** schreibt einen früheren Stand zurück; der Hinweis unten bietet kurz **Rückgängig** an.
- **Gelöschte Buchungen:** **Einstellungen → Gelöschte Buchungen** listet die zuletzt gelöschten Buchungen, die es nicht mehr gibt, mit **Wiederherstellen**.
- Belege, die inzwischen endgültig gelöscht sind (das passiert einige Sekunden nach dem Löschen einer Buchung bzw. beim Entfernen aus einer Buchung), lassen sich nicht zurückholen. Die Buchung kommt dann ohne sie zurück, und der Hinweis sagt, wie viele fehlen.
- Jede Wiederherstellung ist selbst eine Änderung und steht wieder im Verlauf.

Außerhalb der App: im Supabase-Dashboard unter **Table Editor → docs_history** oder im SQL Editor, z. B. alle Änderungen an einer Buchung:

```sql
select at, op, actor_email, old_data, new_data from public.docs_history
where collection = 'tx' and doc_id = '<id>' order by at;
```

Auch den Zeitstempel `updated_at` setzt die Datenbank, nicht mehr die Uhr des Geräts.

### Anmeldung mit Code (Kassenwart)

Das Kassenwart-Konto braucht neben dem Passwort einen 6-stelligen Code aus einer Authenticator-App (TOTP), zum Beispiel Google Authenticator, Microsoft Authenticator, 1Password oder die Passwörter-App auf dem iPhone. Wer nur das Passwort kennt, sieht und ändert nichts. Das prüft die Datenbank selbst (`is_kassenwart()` verlangt die Anmeldestufe `aal2`), nicht nur die App. Das Lesekonto der Prinzen braucht keinen Code.

- **Einrichten:** Bei der ersten Anmeldung nach dem Passwort zeigt die App „Anmeldung mit Code einrichten“: **Einrichten** → QR-Code mit der App scannen (auf demselben Handy: „In der App öffnen“, oder den Schlüssel von Hand eintragen) → angezeigten Code eingeben → **Einrichtung abschließen**.
- **Abzeichen oben rechts:** Während Code-Abfrage und Einrichtung steht dort „Anmeldung“, danach „Kassenwart“. Vor der Anmeldung steht „Nicht angemeldet“, bei einem Konto ohne Rolle „Kein Zugriff“, ist Supabase nicht erreichbar „Nicht erreichbar“.
- **Danach:** Bei jeder neuen Anmeldung fragt die App nach dem Code. Eine bestehende Anmeldung auf einem Gerät bleibt bestehen.
- **Handy verloren oder App gelöscht:** Im Supabase-Dashboard unter **Authentication → Users** das Kassenwart-Konto öffnen und den MFA-Faktor entfernen. Bei der nächsten Anmeldung richtet man den Code neu ein. Wer an das Dashboard kommt, kann das; das Dashboard-Konto selbst sollte deshalb auch mit zweitem Faktor geschützt sein.
- **Voraussetzung im Supabase-Projekt:** **Authentication → Multi-Factor** → *TOTP (App Authenticator)* aktiviert (Standard bei neuen Projekten).
- **Reihenfolge bei der Einführung:** erst die App-Version mit Code-Anmeldung veröffentlichen, dann die Migration `20261217100000_kassenwart_mit_code.sql` ausführen. Andersherum könnte der Kassenwart in der alten App nichts mehr ändern.

**Rolle und Konto:** Die Rolle hängt am Supabase-Konto (Benutzer-ID), nicht an der E-Mail-Adresse. Ändert jemand die Adresse eines Kontos, behält es seine Rolle; ein anderes Konto bekommt durch eine passende Adresse keine Rechte. Wird ein Konto gelöscht, verliert sein Eintrag in `roles` die Wirkung.

**Zum Lesekonto:** Alle Prinzen teilen sich ein Passwort, und die Seite ist öffentlich erreichbar. Wer die Zugangsdaten kennt oder errät, sieht die ganze Kasse (außer Geburtsjahr und Telefon). Ein langes Passwort schützt deutlich besser als ein kurzes. Außerdem kann jedes angemeldete Konto bei Supabase sein eigenes Passwort ändern; ändert jemand das Lesepasswort, setzt der Kassenwart es unter **Authentication → Users** zurück. Wenn das Lesepasswort an jemanden gelangt ist, der es nicht haben soll: dort ändern und neu verteilen.

**Passwörter ändern:** Der Kassenwart ändert sein eigenes Passwort in der App unter **Einstellungen → Zugriff**, das Lesepasswort im Supabase-Dashboard.

### Unterschiede zur claude.ai-Variante

- Downloads (CSV, Kassenbericht) laufen als normaler Browser-Download.
- Die Daten der beiden Varianten sind getrennt. Ein Kontoauszug-Import oder der CSV-Export hilft, Buchungen bei Bedarf zu übertragen.

---

## 20. Betrieb: Wachhalten und Sicherung

Zwei GitHub-Workflows laufen nach Zeitplan und kümmern sich um die Supabase-Variante. Beide lassen sich unter **Actions** auch von Hand starten („Run workflow“). Schlägt ein Lauf fehl, schickt GitHub eine E-Mail.

### Wachhalten (`keepalive.yml`)

Kostenlose Supabase-Projekte **pausieren nach etwa einer Woche ohne Anfragen**; die Kasse ist dann nicht erreichbar, bis man das Projekt im Dashboard wiederherstellt. Der Workflow ruft deshalb **montags und donnerstags** die Datenbankfunktion `keepalive()` auf. Sie liefert nur `1` und liest keine Daten. Antwortet Supabase nicht, versucht er es dreimal im Minutenabstand und schlägt dann fehl.

GitHub schaltet Zeitpläne in öffentlichen Repositories nach 60 Tagen ohne Commit ab. Der Workflow aktiviert deshalb bei jedem Lauf sich selbst und die Sicherung neu; das setzt die Frist zurück.

**Einrichtung:** Die Funktion `keepalive` steht in den Migrationen (`supabase/migrations/`). Wer das Schema vor ihrer Einführung angelegt hat, führt im SQL Editor einmal aus:

```sql
create or replace function public.keepalive() returns integer language sql stable as $$ select 1 $$;
grant execute on function public.keepalive() to anon, authenticated;
```

### Sicherung (`backup.yml`)

Jeden **Sonntag** sichert der Workflow alle Dokumente (Einstellungen, Mitglieder, private Daten, Buchungen), die Rollen, das Änderungsprotokoll und alle Belege. **Nicht** gesichert werden die Anmeldekonten selbst (E-Mail und Passwort liegen in Supabase Auth). Nach einer Wiederherstellung in ein neues Projekt legt man die beiden Konten wie in [Abschnitt 19](#19-github-pages-mit-supabase) neu an. Die Sicherung wird mit AES-256 **verschlüsselt** und als Anhang des Laufs **90 Tage** aufbewahrt. Verschlüsselt wird, weil Anhänge in einem öffentlichen Repository für jeden angemeldeten GitHub-Nutzer herunterladbar sind. Im Protokoll stehen nur Anzahlen, keine Daten.

**Einrichtung:** Zwei Secrets unter **Settings → Secrets and variables → Actions → New repository secret** anlegen:

| Secret | Inhalt |
|---|---|
| `SUPABASE_SECRET_KEY` | geheimer Schlüssel aus Supabase: **Project Settings → API Keys → Secret keys** (`sb_secret_…`) |
| `BACKUP_PASSWORD` | ein langes Passwort nur für die Sicherungen. **Sicher aufbewahren:** Ohne dieses Passwort lässt sich keine Sicherung öffnen. |

Oder im Terminal (fragt den Wert ab, ohne ihn anzuzeigen):

```bash
gh secret set SUPABASE_SECRET_KEY
gh secret set BACKUP_PASSWORD
```

Danach einmal **Actions → Sicherung → Run workflow** starten und prüfen, dass der Lauf grün ist.

### Sicherung öffnen und zurückspielen

1. Unter **Actions → Sicherung** den gewünschten Lauf öffnen und den Anhang `kasse-JJJJ-MM-TT` herunterladen (eine ZIP-Datei mit `kasse-JJJJ-MM-TT.tar.gz.enc`).
2. Entpacken und entschlüsseln (fragt nach `BACKUP_PASSWORD`):
   ```bash
   scripts/sicherung-entschluesseln.sh kasse-JJJJ-MM-TT.tar.gz.enc wiederherstellung
   ```
   Im Ordner `wiederherstellung/sicherung/` liegen `kasse.json` (alle Daten, lesbar) und `belege/`.
3. Zurückspielen in Supabase (überschreibt Einträge mit gleicher ID, löscht nichts). Das Änderungsprotokoll wird nur übernommen, wenn es im Ziel noch leer ist, sonst stünde alles doppelt darin; es bleibt in `kasse.json` lesbar. Die Zeitstempel `updated_at` bleiben wie gesichert.
   ```bash
   SUPABASE_SECRET_KEY=sb_secret_… node scripts/supabase-backup.mjs restore wiederherstellung/sicherung --ja
   ```

Ohne `--ja` spielt das Skript nichts zurück. Den geheimen Schlüssel nie in Dateien im Repository schreiben.

### Belege abgleichen

Bei jeder Sicherung vergleicht das Skript die Dateien im Speicher `belege` mit den Belegen in den Buchungen und meldet zwei Fälle als Warnung im Lauf (nur Anzahlen):

| Meldung | Bedeutung | Was tun |
|---|---|---|
| *verwaist* | Datei im Speicher, die zu keiner Buchung gehört. Entsteht z. B., wenn die Seite direkt nach dem Löschen einer Buchung geschlossen wurde. | Nichts Dringendes. Die Namen stehen in der Sicherung (`kasse.json` → `receiptCheck.orphans`); bei Bedarf im Supabase-Dashboard unter **Storage → belege** löschen. |
| *fehlen* | Eine Buchung nennt einen Beleg, den es im Speicher nicht gibt. | Buchung prüfen und den Beleg neu hochladen. Namen unter `receiptCheck.missing`. |

Gelöscht wird dabei nichts.

---

*Wesselbleker Prinzen im UHC · Freizeithockey ab 35 · Sixpack Liga · Prinzen Herbst Cup*
*Uhlenhorster Hockeyclub e.V. · Wesselblek, Hamburg*
