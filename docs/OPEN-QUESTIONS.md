# AscotPMS – Offene Punkte und fehlendes Material

Claude Code: Für jeden offenen Punkt mit Platzhaltern arbeiten (gekennzeichnet `TODO(OQ-x)` im Code oder in den Seed-Daten), nichts erfinden. Erledigte Punkte bleiben mit Datum und Ergebnis stehen.

## Material, das Mike liefert (Ablage unter `docs/samples/`)

| Nr. | Was | Wofür | Status |
| --- | --- | --- | --- |
| OQ-1 | Testdatei der Altdaten aus VelCOM/VelHotel (anonymisiert), mit Angabe von Programm, Version und Dateityp | Altdaten-Analyse in M1, Migration in M8, Bestätigung des Rechnungsnummern-Formats (D-009) | offen |
| OQ-2 | Je ein Buchungsbestätigungs-PDF von Booking.com und HRS (anonymisiert), außerdem je eine Reservierungsübersicht (CSV/XLSX) aus dem Portal | Parser und Abgleich in M8 | offen |
| OQ-3 | Logo als Vektor (SVG oder PDF), Firmendaten für Rechnung und Briefkopf: Steuernummer, USt-IdNr., Bankverbindung (IBAN/BIC), Handelsregister, Geschäftsführung, Telefon, E-Mail, Website | Einstellungen und Druckvorlagen ab M1/M5 | offen |
| OQ-4 | AGB-Text (aktuelle Fassung) | Unterschrift am Tablet in M4 | offen |
| OQ-5 | Angebots-Textbausteine und ein Beispielangebot (falls vorhanden) | Angebote in M6 | offen |
| OQ-6 | Akkordsatz-Tabelle: Reinigungsart × Zimmerkategorie, Abrechnungsrhythmus, Empfänger der Abrechnung; Namen der Zimmermädchen | Housekeeping in M7 | offen |
| OQ-7 | Letzte vergebene Rechnungsnummer in VelCOM und das Format (z. B. `2026-01234`) | Nummernkreis-Startwert in M5 | offen |
| OQ-8 | Zugangsdaten des Mailservers (Anbieter, Server, Port, Benutzer, App-Passwort, Absenderadresse) – nicht ins Repo, nur in die Einstellungen | E-Mail-Versand in M6 | offen |
| OQ-9 | Das heutige Tagesabschluss-Excel als Vorlage für die Spaltenstruktur | Tagesabschluss-Bericht in M4/M5 | offen |
| OQ-10 | Preislisten (aktuelle Zimmerpreise je Kategorie, Saisons, Firmenpreise) und Frühstückspreis | Seed für M2 | offen |

## Klärungen mit Dritten

| Nr. | Frage | Mit wem | Status |
| --- | --- | --- | --- |
| OQ-11 | Darf das Hotel laut Händlervertrag Kartennummern speichern (PCI DSS)? Welche Auflagen? | Nexi | offen |
| OQ-12 | Cloud-TSE fiskaly: Freigabe, Kosten, Anmeldung; Kassenmeldung ans Finanzamt (ELSTER) vor Go-live; ist VelCOM heute schon mit einer TSE gemeldet? | Steuerberater | offen |
| OQ-13 | ZUGFeRD-Übergang: Kann VelCOM ab 1.1.2027 Firmenrechnungen als E-Rechnung ausstellen, bis das neue Programm läuft? | Velox / Steuerberater | offen |
| OQ-14 | Nexi: Kassenanbindung per ZVT am vorhandenen Terminal freischalten (Modell bestätigen, steht auf dem Gerät), Terminal mit fester IP ins Hotel-WLAN/LAN; nebenbei fragen, ob Vorautorisierung und Buchung des Endbetrags über ZVT möglich sind | Nexi | offen (Phase 2) |
| OQ-21 | Nexi Paygate / PayByLink | entfällt (D-027) | erledigt 30.11. |
| OQ-15 | Reicht der Tagesabschluss als PDF für die Buchhaltung, oder wird ein Buchungsexport gebraucht? | Steuerberater | offen |
| OQ-16 | Steuersätze Hund und Zustellbett bestätigen (D-012) | Steuerberater | offen |
| OQ-23 | Meldescheine werden nicht gelöscht (D-042); § 30 Abs. 4 BMG verlangt die Vernichtung binnen drei Monaten nach Ablauf eines Jahres ab Anreise. Ist das Aufbewahren zulässig, oder braucht es in M4 eine Liste „Meldescheine älter als 15 Monate“ mit Löschknopf (von Hand, ohne Automatik)? | Steuerberater / Datenschutz | offen |
| OQ-24 | Gutschein-Einlösung: Einzweck- oder Mehrzweckgutschein, Steuer bei Ausgabe oder Einlösung? (SPEC führt „Gutschein“ als Zahlart und als Artikel) | Steuerberater | offen |

## Technische Klärungen

| Nr. | Frage | Status |
| --- | --- | --- |
| OQ-17 | Entwicklungsrechner: Windows (mit WSL?) oder Mac; Node 22, Git, pnpm vorhanden? | teilweise: gebaut wird in Claude Code in einer Linux-Umgebung (30.11.); offen bleibt ein Windows-Rechner mit Node 22, pnpm und Git für die Abnahme des Dienstes in M1 |
| OQ-18 | Tablet-Modell für Unterschriften (Android oder iPad) und WLAN-Erreichbarkeit des PCs (feste IP) | offen |
| OQ-19 | Anzahl Personen je Rolle (Rezeption, Housekeeping-Leitung, Buchhaltung) für die Seed-Benutzer | offen |
| OQ-20 | Zweite Testperson ab M4 | offen |
| OQ-22 | Zimmer-Stammdaten: Etage, Bettenzahl, Zustellbett möglich, Ausstattung je Zimmer (Betten werden für die Beherbergungsstatistik gebraucht) | offen |
