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
| D-014 | 2026-11-30 | Löschfristen | Keine automatischen Fristen für Karteien und Kartendaten; manuelles Löschen/Anonymisieren; Ausnahme: Meldescheine werden gesetzlich nach 15 Monaten gelöscht | FAQ C9; BMG |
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
| | | | | |
