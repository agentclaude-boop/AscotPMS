# Änderungen

Format: je Meilenstein ein Abschnitt, neueste oben. Der Git-Tag steht in Klammern.

## M1 – Grundgerüst (`m1`) – 30.11.2026

### Neu
- Projektgerüst: Next.js 16, TypeScript (strict), SQLite im WAL-Modus über Drizzle ORM, Tailwind, Vitest, Playwright, ESLint mit Architektur-Regeln.
- Datenbank mit Migrationen; vor jeder Migration wird automatisch gesichert, wenn schon Daten vorhanden sind.
- Anmeldung mit Login und Passwort (Argon2id), Sitzung bis zum Abmelden, Sperre für eine Minute nach fünf Fehlversuchen, Abmelden-Knopf in der Kopfzeile.
- Fünf Standardrollen mit Rechten nach SPEC Abschnitt 4; Rechte-Matrix für den Admin; Prüfung serverseitig in jedem Service.
- Benutzerverwaltung: anlegen mit Startpasswort (Wechsel bei der ersten Anmeldung erzwungen), Name und Rolle ändern, Passwort zurücksetzen, deaktivieren statt löschen; der letzte Admin ist geschützt.
- Änderungsprotokoll: jede schreibende Aktion mit Benutzer, Zeit, Adresse und Vorher/Nachher; nur anfügbar (Datenbank-Trigger); Ansicht mit Filtern.
- Firmendaten mit Prüfung von E-Mail, USt-IdNr., IBAN und BIC; fehlende Angaben sind markiert und erscheinen als Aufgabe im Cockpit.
- Grunddaten: 40 Zimmer (1–39 und 141), vier Kategorien, Hoteldatum.
- Cockpit-Hülle mit Aufgaben, Systemzustand und Hausdaten; Systemstatus-Seite und `/api/health`.
- Sicherung: täglich zur eingestellten Uhrzeit (Standard 03:00), von Hand und per `pnpm backup:now`; Prüfsumme, Integritätsprüfung, 30 Tage Aufbewahrung, optional zweites Ziel; verpasste Sicherung wird nachgeholt.
- Windows-Dienst: `pnpm build:service` (Datenordner, Build, Datenbank, Erst-Admin, Dienst mit Autostart, Desktop-Verknüpfung im App-Modus), `pnpm service:update`, `pnpm service:uninstall`, jeweils mit `--dry-run`.
- Oberflächentexte vollständig in `src/i18n/de.json`.

### Nach der ersten Abnahme
- Installation unter Windows ohne Compiler (D-054), Node.js 24 LTS empfohlen (D-053), keine Telemetrie von Next.js (D-055).
- Verknüpfung zusätzlich im Startmenü; neuer Befehl `pnpm service:shortcut`.
- Dienst-Skripte bleiben bei unvollständiger Installation oder gestopptem Dienst nicht mehr hängen.
- Abnahme A–F bestanden, G (Autostart nach Neustart) offen.

### Entscheidungen
- D-028 bis D-055 in `docs/DECISIONS.md`, darunter D-042 (Meldescheine ohne Löschjob) und D-043 (Abnahme des Dienstes auf Windows).
