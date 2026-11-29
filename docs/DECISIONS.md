# AscotPMS – Entscheidungsprotokoll

Jede Entscheidung bekommt eine Nummer, ein Datum, die Frage, die Entscheidung und den Grund. Claude Code trägt eigene Entscheidungen unten an; umgekehrte Entscheidungen werden nicht gelöscht, sondern mit Verweis ergänzt („ersetzt durch D-0xx“).

| Nr. | Datum | Frage | Entscheidung | Grund |
| --- | --- | --- | --- | --- |
| D-001 | 2026-11-30 | Server oder Einzelplatz? | Einzelplatz: Dienst auf dem Rezeptions-PC, Bedienung im Browser-Fenster (App-Modus), Tablet nur für Unterschriften | Es gibt nur einen Arbeitsplatz (FAQ B1/B2) |
| D-002 | 2026-11-30 | Datenbank | SQLite (better-sqlite3, WAL) über Drizzle ORM; kein SQLite-spezifisches SQL, damit PostgreSQL als Upgrade-Pfad bleibt | Ein Benutzer, keine Installation, Backup per Dateikopie |
| D-003 | 2026-11-30 | Sprache und Framework | TypeScript durchgehend, Next.js (App Router), Tailwind + shadcn/ui | Eine Sprache, starke Typen für Geld/Datum, bestes Tooling für den Zimmerplan |
| D-004 | 2026-11-30 | Housekeeping-App? | Nein. Putzlisten und Kontrolllisten werden gedruckt; keine Rückmeldung ins System | FAQ E3/E4 |
| D-005 | 2026-11-30 | Barzahlungen | Werden im PMS gebucht (Zahlart Bar, Kassensitzung, Wechselgeld); damit ist das PMS ein elektronisches Aufzeichnungssystem → TSE-Pflicht | FAQ C1 |
| D-006 | 2026-11-30 | TSE-Anbieter | fiskaly SIGN DE (Cloud-TSE) plus fiskaly DSFinV-K, hinter einem Adapter mit Fake-Implementierung | Keine Hardware, reine API, BSI-zertifiziert; Bestätigung durch Steuerberater offen (N2) |
| D-007 | 2026-11-30 | Welche Vorgänge werden TSE-signiert? | Jede festgeschriebene Rechnung/Gutschrift und jede Kassenbewegung, unabhängig von der Zahlart | Einfache, lückenlose Regel; Steuerberater kann sie später einschränken |
| D-008 | 2026-11-30 | E-Rechnung | ZUGFeRD (EN-16931-Profil, PDF/A-3) für jede Rechnung an ein Unternehmen ab Version 1; Bibliothek `@stackforge-eu/factur-x`, Ausweichkandidat `@e-invoice-eu/core` | Umsatz über 800.000 € → Pflicht ab 1.1.2027 (FAQ C5) |
| D-009 | 2026-11-30 | Rechnungsnummern | Fortführung des VelCOM-Nummernkreises (Format und Startwert in den Einstellungen); Rechnungen und Gutschriften teilen sich einen Kreis; Jahreswechsel-Logik nach VelCOM-Format, wird an der Testdatei bestätigt | FAQ C2; lückenlose Folge |
| D-010 | 2026-11-30 | Rechnung bearbeiten | Entwurf frei; nach Festschreibung nur Storno/Gutschrift plus neue Rechnung; die Oberfläche bietet „Rechnung korrigieren“, das genau diesen Weg geht | GoBD-Unveränderbarkeit |
| D-011 | 2026-11-30 | Frühstück | Immer eigener Artikel, nie im Zimmerpreis; Steueraufteilung 85 % zu 7 % und 15 % zu 19 %, konfigurierbar | FAQ A3; Aufteilungsgebot, Vereinfachungsregel |
| D-012 | 2026-11-30 | Steuersatz Hund und Zustellbett | Hund 19 % (keine Beherbergungsleistung), Zustellbett 7 % (Teil der Beherbergung) | Vorläufig; Steuerberater bestätigt, Werte sind Einstellungen |
| D-013 | 2026-11-30 | Kartendaten | Manuell notierte Kartennummern (Garantie) an Reservierung oder Gast, verschlüsselt (AES-256-GCM, Schlüssel in der Konfiguration), nie CVV, maskiert, Vollanzeige nur mit Recht und Audit, Löschbutton | FAQ C9 und Klarstellung vom 30.11.; PCI-DSS-Freigabe durch Nexi offen (N1) |
| D-014 | 2026-11-30 | Löschfristen | Keine automatischen Fristen für Karteien und Kartendaten; manuelles Löschen/Anonymisieren; Ausnahme: Meldescheine werden gesetzlich nach 15 Monaten gelöscht (Ausnahme ersetzt durch D-042) | FAQ C9; BMG |
| D-015 | 2026-11-30 | Tagesabschluss | Manuell per Knopf, ab 0 Uhr des Folgetags erlaubt, idempotent je Hoteldatum; kein automatischer Lauf | FAQ A9 |
| D-016 | 2026-11-30 | Listen | Werden nie automatisch gedruckt; jeder Druck ist eine Aktion mit Vorschau | FAQ A9 |
| D-017 | 2026-11-30 | OTA-Anbindung | Kein Channel-Manager; PDF-Import mit regelbasierten Parsern je Quelle und Prüfbildschirm; Abgleich über hochgeladene Übersichtslisten | FAQ D1 und Zusatzwunsch |
| D-018 | 2026-11-30 | Terminal | Ersetzt durch D-027 | – |
| D-019 | 2026-11-30 | Website | Phase 2: Anbindung über einen Relay-Dienst, weil der PC nicht aus dem Internet erreichbar sein soll | FAQ D2/B4 |
| D-020 | 2026-11-30 | Sitzungen | Keine automatische Sperre; Abmelden beim Schichtwechsel von Hand; keine 2FA in Version 1 | FAQ F2/F4 |
| D-021 | 2026-11-30 | Backup | Täglich 03:00 auf denselben PC (30 Tage), zweites Ziel konfigurierbar und empfohlen; Kartendaten-Schlüssel nicht im Backup | FAQ B5 |
| D-022 | 2026-11-30 | Altdaten | Vollständige Übernahme inklusive vergangener Aufenthalte und Rechnungen (als unveränderbarer Altbestand); Importformat wird an der Testdatei festgelegt | FAQ B7 |
| D-023 | 2026-11-30 | Dokumentsprachen | Oberfläche nur Deutsch; Gäste-Dokumente Deutsch und Englisch | FAQ G4/A10 |
| D-024 | 2026-11-30 | Kein DATEV | Tagesabschluss als PDF mit Vorschau; DATEV-Export nur auf Wunsch des Steuerberaters in Phase 2 | FAQ C4 |
| D-025 | 2026-11-30 | Zimmermädchen-Zugang | Kein Benutzerkonto; Rollen: Admin, Manager, Rezeption, Housekeeping-Leitung, Buchhaltung | FAQ E3 |
| D-026 | 2026-11-30 | Automatische Kartenbelastung aus dem Programm | Ersetzt durch D-027 | – |
| D-027 | 2026-11-30 | Terminal und Zahlungs-Gateway | Terminal-Anbindung bleibt als Phase 2, aber nur als Betragsübergabe per ZVT (Betrag senden, Ergebnis und Belegnummer zurück; später optional Vorautorisierung); kein Zahlungs-Gateway, kein Zahlungslink, keine Tokenisierung (Nexi Paygate), auch nicht später. Kartennummern werden nie vom Programm übertragen | Entscheidung von Mike am 30.11.: kein zweiter Vertrag, aber kein Abtippen des Betrags |

## Von Claude Code ergänzte Entscheidungen

| Nr. | Datum | Frage | Entscheidung | Grund |
| --- | --- | --- | --- | --- |
| D-028 | 2026-11-30 | Versionen des Stacks | Aktuelle stabile Hauptversionen zum Projektstart (Next.js 16, React 19, Tailwind 4, Drizzle 0.45, better-sqlite3 13), exakt festgeschrieben; verträgt sich ein Entwicklungswerkzeug nicht, gilt die vorherige Hauptversion | Reproduzierbare Installation auf dem Rezeptions-PC |
| D-029 | 2026-11-30 | Anmeldung und Sitzungen | Eigene Umsetzung ohne Auth-Bibliothek: Tabelle `sessions` mit zufälligem Token (nur der SHA-256-Hash wird gespeichert), Cookie HttpOnly und SameSite=Strict, kein Ablauf; Sitzung endet durch Abmelden, Deaktivieren oder Passwort-Reset. Passwort mindestens 8 Zeichen, keine Zusammensetzungsregeln | SPEC 6.12 verlangt Sitzung bis zum Abmelden ohne Timeout (D-020); wenige Anforderungen, keine zusätzliche Abhängigkeit |
| D-030 | 2026-11-30 | Neue Abhängigkeiten in M1 | `@node-rs/argon2` (Argon2id), `ulid` (IDs), `zod` (Eingabeprüfung) | Argon2id und ULID sind von der SPEC verlangt; `@node-rs/argon2` liefert fertige Windows-Binärdateien, auf dem Rezeptions-PC ist kein Compiler nötig |
| D-031 | 2026-11-30 | Rechte-Matrix: Zellen ohne reines Ja/Nein | Eigene Codes: `billing.discount.unlimited` (über 10 %), `cash.read`, `payroll.read`, `exports.day_close`, `settings.number_ranges`; TSE- und Kassen-Einstellungen hängen an `users.admin`; Berichte als `reports.daily`, `reports.housekeeping`, `reports.finance` | Rechte bleiben einfache Codes, die serverseitig mit `requirePermission` prüfbar sind |
| D-032 | 2026-11-30 | SQLite-spezifisches SQL | Zwei bewusste Ausnahmen: Trigger für Unveränderbarkeit (Audit, später Rechnungen) als handgeschriebene Migration und `VACUUM INTO` im Backup-Job. Beide Stellen sind gekennzeichnet, das PostgreSQL-Gegenstück wird in der Migration notiert | CLAUDE.md verlangt Trigger und SPEC 6.16 `VACUUM INTO`; Drizzle bildet beides nicht dialektneutral ab |
| D-033 | 2026-11-30 | Datenordner und Konfiguration | Produktiv `C:\ProgramData\AscotPMS\` mit `db`, `archive`, `backups`, `logs` und `config.json`; in der Entwicklung `./data`; überschreibbar mit `ASCOT_DATA_DIR`. `config.json` wird nicht mitgesichert | Daten getrennt vom Programmordner, damit Updates sie nicht berühren; der Kartendaten-Schlüssel (M3) liegt später in `config.json` |
| D-034 | 2026-11-30 | Netzwerk-Erreichbarkeit | Der Server hört bis M4 nur auf 127.0.0.1; mit dem Tablet wird im LAN ausschließlich `/sign` freigegeben | SPEC Abschnitt 9: keine offenen Ports außer dem für das Tablet |
| D-035 | 2026-11-30 | Zeitgesteuerte Jobs | node-cron läuft im selben Prozess wie die Anwendung (Start über `instrumentation.ts`); kein zweiter Dienst | Ein Dienst, ein Log, eine Installation |
| D-036 | 2026-11-30 | Daten laden und ändern in der Oberfläche | Lesen in Server-Komponenten, Ändern über Server Actions, die Services aufrufen; TanStack Query nur für interaktive Ansichten (Zimmerplan ab M2) | Wenig Code, eingebauter Herkunfts-Check gegen CSRF, Fachlogik bleibt in den Services |
| D-037 | 2026-11-30 | Seed und erste Anmeldung | Grunddaten (Rollen, Zimmer, Kategorien, Einstellungen, Hoteldatum) immer; Testbenutzer je Rolle nur in Entwicklung und Abnahme; die Installation legt einen Admin mit Einmal-Passwort an. Neues Feld `users.must_change_password` (auch nach Passwort-Reset) | Keine bekannten Standardpasswörter im Echtbetrieb; OQ-19 bleibt offen, echte Personen legt der Admin an |
| D-038 | 2026-11-30 | Zimmer-Stammdaten im Seed | 40 Zimmer nur mit Nummer und Sortierung; Etage, Betten, Zustellbett und Ausstattung bleiben leer (`TODO(OQ-22)`) | Nichts erfinden |
| D-039 | 2026-11-30 | Adressen der Seiten | Pfade englisch (`/settings`, `/audit`), Beschriftungen deutsch aus `de.json` | Dateinamen sind laut CLAUDE.md englisch; Pfade entstehen aus Dateinamen |
| D-040 | 2026-11-30 | Dienstkonto | Zunächst das Standardkonto von node-windows (Lokales System); Umstellung auf ein Konto mit Minimalrechten vor dem Go-live in M8 | Lässt sich in der Linux-Bauumgebung nicht prüfen; bis M4 hört der Dienst nur auf 127.0.0.1 |
| D-041 | 2026-11-30 | Akzentfarbe ohne Logo | Neutrales dunkles Schiefergrau als eine CSS-Variable, bis das Logo vorliegt (OQ-3) | Nichts erfinden; später eine Zeile ändern |
| D-042 | 2026-11-30 | Meldescheine löschen? | Meldescheine werden nicht automatisch gelöscht; es gibt keinen Löschjob. Sie bleiben am Aufenthalt wie AGB-Unterschriften. Ersetzt die Ausnahme in D-014 | Entscheidung von Mike am 30.11. Hinweis: § 30 Abs. 4 BMG verlangt die Vernichtung binnen drei Monaten nach Ablauf eines Jahres; Klärung in OQ-23 |
| D-043 | 2026-11-30 | Abnahme des Windows-Dienstes (Frage aus dem M1-Plan) | Gebaut und getestet wird unter Linux; Dienst-Registrierung, Autostart und Verknüpfung prüft Mike in der Abnahme mit `pnpm build:service` auf einem Windows-Rechner, Befunde behebt Claude Code | Empfehlung angenommen von Mike am 30.11. |
