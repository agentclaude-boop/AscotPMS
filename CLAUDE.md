# AscotPMS – Projektverfassung

## Was das ist
Hotelverwaltungsprogramm (PMS) für das Hotel Ascot Remscheid: 40 Zimmer (Nummern 1–39 und 141), Betreiber A&H Hotelmanagement GmbH, Hastener Str. 100, 42855 Remscheid. Ersetzt das bisherige Programm VelCOM (Velox) vollständig, einschließlich aller Altdaten. Läuft als Dienst auf dem einen Rezeptions-PC (Windows) und wird in einem Browser-Fenster im App-Modus bedient; dazu kommt ein Unterschriften-Tablet im Hotel-WLAN. Ein Haus, ein Arbeitsplatz, kein Server.

Nutzer: Rezeption, Manager/Geschäftsführung, Housekeeping-Leitung, Buchhaltung. Zimmermädchen arbeiten mit gedruckten Listen und haben keinen Zugang.

Pflichtlektüre zu Beginn jeder Sitzung, in dieser Reihenfolge:
1. `docs/SPEC.md` – die Spezifikation (was gebaut wird, alle Regeln)
2. `docs/ROADMAP.md` – Meilensteine und Abnahmekriterien
3. `docs/DECISIONS.md` – getroffene Entscheidungen (nie stillschweigend umkehren)
4. `docs/OPEN-QUESTIONS.md` – offene Punkte und fehlendes Material

## Sprache
- Gespräch, Doku, Commit-Texte, Oberfläche: Deutsch. Code, Bezeichner, Tabellen, Dateinamen: Englisch.
- Oberflächentexte nie hartkodiert, sondern in `src/i18n/de.json`. Die Oberfläche ist nur Deutsch; Gäste-Dokumente gibt es in Deutsch und Englisch (Vorlagen).

## Stack (nur mit Rücksprache ändern)
Next.js (App Router) · TypeScript strict · SQLite (better-sqlite3, WAL-Modus) über Drizzle ORM · Tailwind + shadcn/ui · TanStack Query/Table · dnd-kit (Zimmerplan) · Vitest · Playwright · node-cron · Nodemailer · Chromium über Playwright für PDF · `@stackforge-eu/factur-x` für ZUGFeRD (EN-16931-Profil) · fiskaly SIGN DE und fiskaly DSFinV-K hinter einem Adapter · pdf-parse für den OTA-Import · Windows-Dienst (node-windows) · Installer per Skript (`pnpm build:service`).

## Architektur-Regeln
- Ein Ordner je Modul unter `src/modules/<name>/`: rooms, articles, pricelists, reservations, guests, offers, frontoffice, billing, cash, documents, housekeeping, imports (OTA), migration (Altdaten), users, reports, settings. Jedes Modul hat `schema.ts`, `service.ts`, `permissions.ts`, `events.ts`, `ui/`.
- Fachlogik kennt kein Next.js: Services sind reine Funktionen mit der DB-Transaktion als Parameter, damit sie mit Vitest testbar bleiben.
- Module reden über Ereignisse (`src/lib/events`): reservation.created, reservation.changed, reservation.cancelled, reservation.checked_in, reservation.checked_out, offer.sent, offer.accepted, invoice.finalized, invoice.cancelled, cash.posted, day.closed, room.status_changed, import.completed. Kein Modul importiert aus einem anderen außer über dessen `index.ts`.
- Integrationen (TSE, Terminal per ZVT in Phase 2, später Website) nur hinter Interfaces in `src/integrations/<name>/` mit Fake-Implementierung für Tests. Der echte TSE-Adapter wird nur aktiv, wenn Schlüssel in der Konfiguration stehen.
- Alle Einstellungen (Steuersätze, Nummernkreise, Vorlagen, Preislisten, Zahlarten, Rollen, Firmendaten, Housekeeping-Regeln, E-Mail-Server) in der Datenbank, nie im Code.
- Datenbankzugriff nur über Drizzle; SQLite-spezifisches SQL vermeiden, damit PostgreSQL als Upgrade-Pfad bleibt.

## Unverhandelbare Fachregeln
- Geldbeträge als Integer in Cent, nie Float. Rundung kaufmännisch je Rechnungszeile, Steuer je Steuersatz summiert.
- Steuersätze mit Gültigkeitsdatum: Logis 7 %, Speisen 7 %, Getränke 19 %, Sonstiges 19 %. Frühstück ist immer ein eigener Artikel (Steueraufteilung 85 % zu 7 % und 15 % zu 19 %, konfigurierbar), nie Teil des Zimmerpreises.
- Jedes Zimmer ist in jeder Kategorie belegbar; Kategorie und Preisliste werden an der Reservierung gespeichert, der Preis je Nacht wird daraus gezogen und bleibt je Reservierung änderbar.
- Artikel haben Preis, Steuersatz, Artikelkategorie und ein Rechnungstext-Feld; der Rechnungstext erscheint nur bei diesem Artikel auf der Rechnung. Artikel „Diverses“ mit freiem Preis und Freitext.
- Rechnungsnummern werden lückenlos aus VelCOM fortgeführt (Startwert und Format in den Einstellungen); Vergabe in einer Transaktion. Rechnungen und Gutschriften teilen sich einen Nummernkreis.
- Rechnungen: Entwurf frei änderbar; nach Festschreibung kein UPDATE, kein DELETE (DB-Trigger). Korrektur nur per Storno/Gutschrift plus neue Rechnung. Jede festgeschriebene Rechnung wird als PDF archiviert; Rechnungen an Unternehmen zusätzlich als ZUGFeRD (EN-16931-Profil) im selben PDF, vor der Festschreibung validiert.
- Sammelrechnungen über mehrere Zimmer und Aufenthalte sind Standard; Rechnung wird direkt nach Abreise erstellt und versendet; Zahlungsziel „sofort nach Erhalt“ als Standardtext.
- Barkasse: Barzahlungen laufen über die Zahlart Bar auf dem Rechnungskonto; Kassenbuch mit Anfangsbestand je Schicht, Wechselgeldrechner, Zählprotokoll. Jede festgeschriebene Rechnung und jede Kassenbewegung wird über den TSE-Adapter signiert; die Signaturdaten stehen auf dem Beleg. DSFinV-K-Export je Zeitraum. Bei TSE-Ausfall wird mit Ausfallvermerk gebucht und nachgemeldet.
- Kartendaten: Es handelt sich um Kartennummern, die die Rezeption von Hand an der Reservierung notiert (Garantie, telefonisch oder aus Portalbuchungen), nicht um Terminal-Daten. Gespeichert werden nur Nummer, Ablauf und Inhaber, nie die Prüfziffer. Verschlüsselt mit AES-256-GCM, Schlüssel aus der Konfiguration (nicht in der DB, nicht im Backup), maskierte Anzeige, Vollanzeige nur mit Recht `cards.view` und Audit-Eintrag, Löschbutton je Reservierung und je Kartei.
- Jede schreibende Aktion erzeugt einen Audit-Eintrag (Benutzer, Zeit, Entität, Aktion, vorher, nachher als JSON); die Audit-Tabelle ist nur anfügbar.
- Rechte werden serverseitig in jedem Service geprüft (`requirePermission`), nie nur in der Oberfläche.
- Zeiten in UTC; das Hoteldatum ist ein eigenes Feld, das nur der Tagesabschluss wechselt. Der Tagesabschluss ist ein Knopf (ab 0 Uhr erlaubt) und läuft nie automatisch.
- Verfügbarkeit wird in einer Transaktion geprüft: Doppelbelegung ist technisch unmöglich.
- Unterschriften (AGB für alle Gäste, Meldeschein nur bei nicht-deutscher Staatsangehörigkeit) als PDF mit Zeitstempel am Aufenthalt; Meldescheine werden nach 15 Monaten per Job gelöscht. Sonst keine automatischen Löschfristen; Karteien und Kartendaten werden nur von Hand gelöscht.
- Keine automatische Bildschirmsperre; Abmelden beim Schichtwechsel von Hand.
- Terminal: Version 1 bucht Kartenzahlungen von Hand mit Belegnummer; Phase 2 sendet nur den Betrag per ZVT ans Terminal. Nie Kartennummern ans Terminal übertragen, kein Zahlungs-Gateway, kein Zahlungslink (D-027).
- Listen werden nie automatisch gedruckt; jeder Druck ist eine bewusste Aktion mit Vorschau.

## Arbeitsweise
- Jeder Meilenstein beginnt im Plan-Modus; der Plan geht nach `docs/plans/M<N>.md`. Code erst nach meinem „go“.
- Blockierende Fragen sofort, höchstens drei, jede mit Empfehlung. Nicht-blockierende: Standard aus SPEC wählen und in `docs/DECISIONS.md` eintragen (Datum, Frage, Entscheidung, Grund).
- Definition of Done je Funktion: Migration · Service mit Unit-Tests · Oberfläche · Rechteprüfung · Audit · Seed-Daten · SPEC-Zeile aktualisiert · `pnpm check` grün.
- Fachlogik (Steuer, Nummernkreis, Verfügbarkeit, Akkordlohn, Wechselgeld, ZUGFeRD-Validierung, Kennzahlen) immer mit Unit-Tests; je Meilenstein mindestens eine Playwright-Klickstrecke.
- Commits klein und deutsch (feat/fix/chore/docs); nach jedem Meilenstein Git-Tag `m<N>`.
- Migrationen nie nachträglich ändern; destruktive Migrationen nur mit ausdrücklicher Freigabe.
- Keine neue Abhängigkeit ohne Eintrag in `docs/DECISIONS.md`.
- Am Ende jedes Meilensteins: `docs/abnahme/M<N>.md` (Klickliste mit Testdaten), `CHANGELOG.md`, `docs/VERFAHRENSDOKU.md` (GoBD-Verfahrensdokumentation) fortschreiben.
- Fehlendes Material (Altdaten-Testdatei, Portal-PDFs, Logo, Firmendaten) nie erfinden: mit Platzhaltern arbeiten, in `docs/OPEN-QUESTIONS.md` eintragen.

## Oberfläche und Dokumente
- Rezeption: kompakt, Tastaturkürzel (N neue Reservierung, / Suche, I Check-in, O Check-out, R Rechnung, T Tagesabschluss), Cockpit als Startseite, Zimmerplan als Herzstück.
- Tablet nur für `/sign`: große Fläche, Unterschrift, Fertig-Knopf; Seite wird vom PC per Token-Link geöffnet.
- Design „professionell statt KI-typisch“: ruhige Palette (Weiß, warmes Grau, eine dunkle Akzentfarbe aus dem Logo), Inter oder Systemschrift, 8-px-Raster, feste Spaltenbreiten, keine Verläufe, keine Emojis, keine Karten-Collagen, keine Marketing-Floskeln; Tabellen mit Zebra-Zeilen und rechtsbündigen Beträgen; Zustände über Text und dezente Farbe.
- Druckvorlagen (Rechnung, Angebot, Bestätigung, Listen): Briefkopf mit Logo links und Firmendaten rechts, Adressfeld nach DIN 5008, Infoblock (Rechnungsnummer, Datum, Leistungszeitraum, Kundennummer, Zimmer), Positionstabelle (Datum, Beschreibung, Menge, Einzelpreis, Steuersatz, Betrag), Steuerübersicht je Satz, Zahlungshinweis, Fußzeile mit Bank, Steuernummer/USt-IdNr., Handelsregister, Geschäftsführung, Seitenzahlen; dasselbe Raster auf allen Dokumenten.
- Jede Aktion gibt Rückmeldung; Fehler stehen verständlich auf Deutsch; nichts geht ohne Bestätigung verloren.

## Befehle
`pnpm dev` · `pnpm check` (lint, typecheck, test) · `pnpm e2e` · `pnpm db:migrate` · `pnpm db:seed` · `pnpm build:service` · `pnpm backup:now` · `pnpm migrate:legacy -- <datei>`
