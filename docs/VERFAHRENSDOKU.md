# AscotPMS – Verfahrensdokumentation (GoBD)

Betreiber: A&H Hotelmanagement GmbH, Hastener Str. 100, 42855 Remscheid · Betrieb: Hotel Ascot Remscheid

Diese Dokumentation beschreibt, wie mit AscotPMS steuerlich relevante Daten erfasst, verarbeitet, gespeichert und geschützt werden. Sie wird mit jedem Meilenstein fortgeschrieben; die Änderungshistorie steht am Ende. Abschnitte, deren Funktion noch nicht gebaut ist, sind als „folgt mit M<N>“ gekennzeichnet.

## 1. Allgemeine Beschreibung

- **Zweck:** Hotelverwaltung (Reservierung, Gäste, Rechnungen, Barkasse, Housekeeping, Berichte) für ein Haus mit 40 Zimmern. Ersetzt VelCOM (Velox).
- **Einsatz:** ein Rezeptions-PC unter Windows; AscotPMS läuft dort als Windows-Dienst und wird im Browser-Fenster bedient. Kein Server, kein Fernzugriff.
- **Beteiligte:** Rezeption, Manager/Geschäftsführung, Housekeeping-Leitung, Buchhaltung, Admin. Zimmermädchen haben keinen Zugang.
- **Fachliche Grundlage:** `docs/SPEC.md` (Spezifikation), `docs/DECISIONS.md` (Entscheidungen).

## 2. Anwenderdokumentation

### 2.1 Benutzer und Anmeldung (seit M1)
- Jeder Mitarbeiter hat ein eigenes Benutzerkonto mit Login und Passwort; gemeinsame Konten sind nicht vorgesehen.
- Neue Konten und zurückgesetzte Passwörter erhalten ein Startpasswort vom Admin, das bei der ersten Anmeldung geändert werden muss. Bis dahin hat das Konto keine Rechte.
- Die Sitzung endet nur durch Abmelden. Beim Schichtwechsel meldet sich der Mitarbeiter von Hand ab (keine automatische Sperre, Entscheidung D-020).
- Nach fünf Fehlversuchen innerhalb von 15 Minuten ist die Anmeldung für dieses Login eine Minute gesperrt.
- Benutzerkonten werden nie gelöscht, nur deaktiviert. So bleibt jede Protokollzeile einer Person zuordenbar.

### 2.2 Rollen und Rechte (seit M1)
- Rechte sind feste Codes (z. B. `billing.invoice.cancel`), Rollen bündeln Rechte. Standardrollen: Admin, Manager, Rezeption, Housekeeping-Leitung, Buchhaltung; Zuordnung nach SPEC Abschnitt 4.
- Nur der Admin ändert Rechte und Benutzer. Jede Änderung steht im Änderungsprotokoll.
- Die Rechteprüfung erfolgt bei jedem Vorgang auf dem Server, unabhängig von der Oberfläche.

### 2.3 Reservierung (seit M2)
- Reservierungen werden im Zimmerplan oder über „Neue Reservierung“ angelegt. Jede Reservierung bekommt eine fortlaufende Nummer aus dem Nummernkreis (ab 1, ohne Lücken, Vergabe in der Transaktion); der Kennbuchstabe zeigt die Art (E Einzel-, S Sammelreservierung, G Gruppe).
- Preise je Nacht kommen aus der Preisliste mit der höchsten Priorität (Standard, Messe, Firmenliste der gebuchten Firma) oder werden von Hand gesetzt; jede Nacht speichert Preis, Quelle und Preisliste.
- Die Stornobedingungen werden bei der Buchung an die Reservierung kopiert; spätere Änderungen der Preisliste wirken nicht rückwirkend.
- Reservierungen werden nie gelöscht: Storno und No-Show sind Status mit Grund, Zeitpunkt und vorgeschlagener bzw. angepasster Gebühr. Zimmer werden dabei freigegeben.
- Jede Änderung (anlegen, ändern, verschieben, verlängern, Preise, Status) steht im Änderungsprotokoll; das Buchungsjournal zeigt sie in zeitlicher Folge.

### 2.4 Rechnung, Kasse, Tagesabschluss
Folgt mit M4 (Tagesabschluss) und M5 (Rechnung, Barkasse, TSE).

## 3. Technische Systemdokumentation

### 3.1 Aufbau (seit M1)
- Anwendung: Next.js (TypeScript) mit eigener Fachlogik je Modul (`src/modules/<name>/service.ts`). Jeder schreibende Vorgang läuft in genau einer Datenbank-Transaktion: entweder wird alles gespeichert (Änderung und Protokolleintrag) oder nichts.
- Datenbank: SQLite-Datei `C:\ProgramData\AscotPMS\db\ascotpms.db`, Zugriff ausschließlich über das Programm. Schemaänderungen nur über nummerierte Migrationen (`drizzle/`), die nachträglich nie geändert werden.
- Identifikation: jeder Datensatz hat eine eindeutige ID (ULID) und die Felder angelegt am/von, geändert am/von.
- Zeit: alle Zeitpunkte in UTC; angezeigt wird Ortszeit Remscheid. Das Hoteldatum (Geschäftstag) ist ein eigenes Feld, das nur der Tagesabschluss weiterschaltet (ab M4).
- Geldbeträge werden als ganze Cent gespeichert, Prozentsätze als Basispunkte (700 = 7,00 %); Anteile werden kaufmännisch gerundet.
- Steuersätze stehen mit Gültigkeitszeitraum in der Datenbank. Artikel verweisen auf einen Steuercode; maßgeblich ist der Satz am Leistungstag. Eine Satzänderung ist ein neuer Eintrag ab Datum, ältere Zeiträume bleiben unverändert.
- Nummernkreise (Reservierungen; ab M5 Rechnungen) vergeben Nummern in derselben Transaktion wie den Vorgang. Wird der Vorgang abgebrochen, ist die Nummer nicht verbraucht. Die nächste Nummer kann nicht verkleinert werden; Format und Startwert ändert nur der Admin.
- Einstellungen (Firmendaten, Sicherung, später Steuersätze, Nummernkreise, TSE) stehen in der Datenbank, nicht im Programmcode.

### 3.2 Änderungsprotokoll (seit M1)
- Jede schreibende Aktion erzeugt einen Eintrag: Zeitpunkt, Benutzer (leer bei Systemvorgängen wie Installation und planmäßiger Sicherung), Bereich, Datensatz-ID, Aktion, Zustand vorher und nachher, Adresse des Rechners.
- Auch Anmeldung, fehlgeschlagene Anmeldung und Abmeldung werden protokolliert.
- Die Tabelle ist nur anfügbar: Ändern und Löschen von Einträgen verhindert die Datenbank selbst (Trigger in Migration `0001_audit_append_only.sql`). Das ist durch einen automatischen Test abgesichert.
- Passwörter, Passwort-Hashes und Sitzungsschlüssel erscheinen nie im Protokoll.
- Einsicht: Menü „Änderungsprotokoll“ für Rollen mit dem Recht `audit.read` (Admin, Manager, Buchhaltung) mit Filtern nach Zeitraum, Benutzer, Bereich und Aktion.

### 3.3 Unveränderbarkeit von Rechnungen und Kassenvorgängen
Folgt mit M5 (Festschreibung, Datenbank-Trigger, Storno nur per Gutschrift, PDF-Archiv, TSE-Signatur, DSFinV-K).

## 4. Betriebsdokumentation

### 4.1 Installation und Update (seit M1)
- Installation: `pnpm build:service` als Administrator. Legt den Datenordner `C:\ProgramData\AscotPMS\` an, baut das Programm, richtet die Datenbank ein, legt den Benutzer `admin` mit Einmal-Passwort an, registriert den Windows-Dienst „AscotPMS“ (Autostart, Neustart nach Absturz) und eine Desktop-Verknüpfung.
- Update: `pnpm service:update`. Ablauf: Sicherung → Dienst stoppen → neuer Programmstand → Abhängigkeiten → Build → Migrationen (mit erneuter Sicherung davor) → Dienst starten.
- Jede Programmversion ist ein Git-Tag (`m1`, `m2`, …); Änderungen stehen in `CHANGELOG.md`.

### 4.2 Datensicherung (seit M1)
- Täglich zur eingestellten Uhrzeit (Standard 03:00), zusätzlich vor jeder Migration, vor jedem Update und auf Knopfdruck.
- Inhalt: konsistente Kopie der Datenbank (auch bei laufendem Betrieb), Prüfsumme (SHA-256), Integritätsprüfung, Einstellungen als Datei, Abgleich des Dokumentarchivs. Der Schlüssel für Kartendaten (ab M3) wird bewusst nicht mitgesichert.
- Ziele: Ordner `C:\ProgramData\AscotPMS\backups` mit 30 Tagen Aufbewahrung; ein zweites Ziel (USB-Platte oder Cloud-Ordner) ist einstellbar und empfohlen.
- War der PC zur Sicherungszeit aus, wird die Sicherung beim nächsten Start nachgeholt.
- Jeder Sicherungslauf wird mit Ergebnis protokolliert; fehlt eine erfolgreiche Sicherung länger als 26 Stunden, zeigt das Cockpit eine dringende Aufgabe.
- Wiederherstellung über die Oberfläche folgt mit M8; bis dahin: Dienst stoppen, Datenbankdatei aus dem Sicherungsordner zurückkopieren, Dienst starten.

### 4.3 Überwachung (seit M1)
- Seite „Systemstatus“: Datenbank, freier Speicher, letzte Sicherung, TSE und E-Mail (ab M5/M6).
- Logdateien in `C:\ProgramData\AscotPMS\logs` mit Rotation.

## 5. Internes Kontrollsystem

| Kontrolle | Umsetzung | Seit |
| --- | --- | --- |
| Zugriffsschutz | Persönliche Konten, Passwort mindestens 8 Zeichen, Argon2id-Hash, Sperre nach Fehlversuchen | M1 |
| Funktionstrennung | Rollen mit Rechte-Codes; z. B. darf die Rezeption keine Rechnungen stornieren | M1 |
| Nachvollziehbarkeit | Änderungsprotokoll nur anfügbar, mit Vorher/Nachher | M1 |
| Schutz der Verwaltung | Der letzte aktive Admin kann weder deaktiviert noch herabgestuft werden; die Rolle Admin behält das Verwaltungsrecht | M1 |
| Datensicherung | Täglich mit Prüfsumme, Überwachung im Cockpit | M1 |
| Keine Doppelbelegung | Eindeutiger Datenbank-Index je Zimmer und Nacht, Hauskapazität je Nacht | M2 |
| Lückenlose Nummern | Vergabe in der Transaktion des Vorgangs; Nummer nicht verkleinerbar | M2 (Reservierung), M5 (Rechnung) |
| Nachvollziehbare Preise | Je Nacht Preis, Quelle und Preisliste gespeichert; Stornobedingungen als Snapshot | M2 |
| Unveränderbare Rechnungen | Festschreibung, Trigger, Storno per Gutschrift | folgt mit M5 |
| Kassensicherung | TSE-Signatur jedes Kassenvorgangs | folgt mit M5 |

## 6. Datenschutz

- Gäste- und Kartendaten folgen mit M3 (Kartennummern verschlüsselt, Vollanzeige nur mit Recht und Protokoll).
- Es gibt keine automatischen Löschfristen, auch nicht für Meldescheine (D-042); die rechtliche Prüfung dazu ist offen (OQ-23).

## Änderungshistorie

| Datum | Stand | Änderung |
| --- | --- | --- |
| 30.11.2026 | m1 | Erste Fassung: Systemübersicht, Benutzer und Rechte, Änderungsprotokoll, Installation, Datensicherung, Kontrollen |
| 30.11.2026 | m2 | Reservierung, Nummernkreise, Steuersätze, Preisermittlung, Überbuchungsschutz; Update stoppt den Dienst vorher |
