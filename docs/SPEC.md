# AscotPMS – Spezifikation

Stand: 30.11.2026 (Abschnitte 4, 5, 6.12 und 6.16 mit M1 ergänzt; 5, 6.2 und 6.3 mit M2). Diese Datei ist die fachliche Wahrheit für das Projekt. Wenn Code und SPEC sich widersprechen, gilt die SPEC; wenn die SPEC eine Frage nicht beantwortet, entscheidet Claude Code nach bestem Wissen und trägt die Entscheidung in `docs/DECISIONS.md` ein. Geänderte Entscheidungen werden hier nachgezogen.

---

## 1. Ziel und Nicht-Ziele

**Ziel:** Ein eigenes Hotelverwaltungsprogramm (PMS) für das Hotel Ascot Remscheid, das VelCOM komplett ersetzt, Altdaten eingeschlossen. Es deckt den gesamten Rezeptionsalltag ab: Reservierung und Zimmerplan, Gästekartei, Angebote, Check-in mit Unterschrift am Tablet, Rechnungen nach deutschem Recht mit ZUGFeRD und Barkasse mit TSE, Bestätigungen und E-Mails, Housekeeping-Listen auf Papier mit Akkordlohn, Tagesabschluss, Statistiken, Benutzerkonten mit Rollen und lückenlosem Änderungsprotokoll.

**Erfolgskriterien**
- Reservierung anlegen in unter 30 Sekunden, Check-in in unter 1 Minute, Rechnung mit einem Klick aus dem Aufenthalt.
- Jede Seite lädt auf dem Rezeptions-PC in unter 300 ms; der Zimmerplan (40 Zimmer × 12 Monate) scrollt flüssig.
- Keine Rechnung ohne Pflichtangaben, Rechnungsnummern lückenlos, nichts wird gelöscht, nur storniert.
- Jede Änderung ist einem Benutzer zugeordnet (wer, wann, was vorher und nachher).
- Tagesabschluss, Putzliste und alle Berichte kommen ohne Excel-Zwischenschritt aus dem Programm.
- Neue Funktionen lassen sich als Modul ergänzen, ohne Bestehendes zu brechen.

**Nicht-Ziele der Version 1**
- Kein Channel-Manager und keine OTA-Schnittstelle: Buchungen von Booking.com und HRS kommen als PDF-Import ins Programm, der Abgleich läuft über hochgeladene Übersichtslisten.
- Keine Website-Buchung: die Website-Anbindung ist Phase 2 (braucht Erreichbarkeit des PCs oder einen Relay-Dienst).
- Terminal-Anbindung erst in Phase 2: das Programm schickt den Betrag per ZVT an das Nexi/Ingenico-Terminal und übernimmt das Ergebnis; bis dahin wird die Kartenzahlung am Terminal ausgeführt und die Zahlart mit Belegnummer von Hand gebucht. Kein Zahlungs-Gateway, kein Zahlungslink, keine Token (Nexi Paygate), auch nicht später (Entscheidung vom 30.11.).
- Kein DATEV-Export, keine Lohnbuchhaltung (Akkordlohn nur als Abrechnung), kein Mehrbetriebs-Modus, kein Restaurant-Kassensystem, keine Housekeeping-App, kein Schließsystem, keine Telefon-/TV-/WLAN-Gebühren, keine Technik-Meldungen (Phase 2), keine Tagungsverwaltung (Phase 2).

---

## 2. Rahmenbedingungen

| Punkt | Festlegung |
| --- | --- |
| Hotel | Hotel Ascot Remscheid, 4 Sterne, 40 Zimmer mit den Nummern 1–39 und 141 (bewusst so). Betreiber: A&H Hotelmanagement GmbH, Hastener Str. 100, 42855 Remscheid |
| Zimmerkategorien | Jedes Zimmer ist in jeder Kategorie belegbar; die Kategorie (EZ, DZ, …) wird beim Anlegen der Reservierung gewählt. Die Kategorienliste ist konfigurierbar; Seed: EZ, DZ, DZ zur Einzelnutzung, Suite |
| Arbeitsplatz | Genau ein Rezeptions-PC (Windows). Das Programm läuft dort als Dienst und wird im Browser-Fenster im App-Modus bedient (`http://localhost:3000`). Kein Server, kein Docker |
| Tablet | Ein Tablet im Hotel-WLAN nur für Gästeunterschriften (AGB, Meldeschein) über die Seite `/sign` |
| Drucker | Vorhandener A4-Drucker; Listen auf A4 oder A5; jeder Druck über die Browser-Druckvorschau |
| Internet | Vorhanden; nötig für E-Mail-Versand und Cloud-TSE. Ohne Internet läuft alles Übrige weiter |
| Fernzugriff | Keiner in Version 1 |
| Backup | Täglich auf demselben PC in einen Backup-Ordner, 30 Tage Rotation; zweites Ziel (USB-Platte oder Cloud-Ordner) konfigurierbar und empfohlen |
| Benutzer | Rollen Admin, Manager, Rezeption, Housekeeping-Leitung, Buchhaltung. Anmeldung und Abmeldung beim Schichtwechsel von Hand, keine automatische Sperre |
| Sprache | Oberfläche Deutsch; Gäste-Dokumente Deutsch und Englisch |
| Zahlarten | Bar, EC, Visa, Mastercard, Amex, Überweisung/Debitor, Gutschein, Anzahlung (konfigurierbar) |
| Terminal | Nexi-Vertrag, Ingenico-Gerät (vermutlich Move/3500), läuft in Version 1 getrennt vom PMS; Phase 2: Betrag per ZVT senden, Ergebnis zurück; kein Zahlungs-Gateway |
| Altsystem | VelCOM (Velox), vorher VelHotel 4.05. Rechnungsnummernkreis wird fortgeführt; Altdaten werden vollständig übernommen |

---

## 3. Glossar

| Begriff | Bedeutung |
| --- | --- |
| Reservierung | Buchung eines oder mehrerer Zimmer für einen Zeitraum durch einen Gast oder eine Firma; hat Status, Kategorie, Preisliste, Preise je Nacht |
| Aufenthalt (Stay) | Ein Zimmer innerhalb einer Reservierung für den gebuchten Zeitraum. Eine Einzelreservierung hat einen Aufenthalt, eine Gruppenreservierung viele |
| Gruppe | Reservierung mit Kontingent (Anzahl Zimmer je Kategorie und Nacht), Rooming-Liste (Zuordnung Gäste zu Zimmern) und Master-Konto |
| Konto (Folio) | Rechnungskonto eines Aufenthalts oder einer Gruppe; sammelt Leistungen und Zahlungen; ein Aufenthalt kann mehrere Konten haben (z. B. Firma zahlt Logis, Gast zahlt Extras) |
| Artikel | Verkaufbare Leistung mit Preis, Steuersatz, Artikelkategorie und Rechnungstext (Logis, Frühstück, Parken, Minibar, Hund, Zustellbett, Diverses, …) |
| Preisliste | Preise je Zimmerkategorie und Nacht mit Gültigkeitszeitraum und Wochentagsregeln; Firmenpreislisten sind Firmen zugeordnet |
| Angebot | Unverbindliches Dokument mit Zimmer, Zeitraum, Preis und Leistungen; kann zur Reservierung werden |
| Hoteldatum | Der Geschäftstag des Hotels; wechselt nur durch den Tagesabschluss |
| Tagesabschluss | Manuell ausgelöster Lauf (ab 0 Uhr erlaubt): bucht Logis und Frühstück für alle Inhouse-Aufenthalte, erzeugt Berichte, schließt die Kasse, wechselt das Hoteldatum |
| Kategoriespiegel | Tabelle freie Zimmer je Kategorie und Tag (Verfügbarkeit) |
| Kassenvorgang | Ein TSE-signierter Vorgang: festgeschriebene Rechnung, Kassenbewegung (Einnahme, Ausgabe, Einlage, Entnahme) |
| Festschreibung | Zeitpunkt, ab dem eine Rechnung unveränderbar ist (Nummer vergeben, PDF archiviert, TSE-Signatur gesetzt) |
| Debitor | Offener Posten: festgeschriebene, noch nicht bezahlte Rechnung |
| OTA | Online-Portal (Booking.com, HRS); Buchungen kommen als PDF ins Programm |
| Altdaten | Alle Daten aus VelCOM/VelHotel: Gäste, Firmen, Reservierungen, Aufenthalte, Rechnungen, auch vergangene |

---

## 4. Rollen und Rechte

Rechte sind Codes; Rollen bündeln Rechte. Die Zuordnung ist in den Einstellungen änderbar (nur Admin). Prüfung immer serverseitig. Zellen ohne reines Ja/Nein sind eigene Codes (D-031): `billing.discount.unlimited` (Rabatt über 10 %), `cash.read`, `payroll.read`, `exports.day_close`, `settings.number_ranges`; die Codes stehen in `src/lib/permissions/codes.ts`, die Standardrollen in `src/lib/permissions/roles.ts`.

| Recht (Code) | Admin | Manager | Rezeption | HK-Leitung | Buchhaltung |
| --- | --- | --- | --- | --- | --- |
| reservations.write (anlegen/ändern/stornieren) | ja | ja | ja | nein | nein |
| offers.write (Angebote schreiben und senden) | ja | ja | ja | nein | nein |
| frontoffice.checkin (Check-in/-out, Unterschriften) | ja | ja | ja | nein | nein |
| billing.invoice.create (Rechnung erstellen und festschreiben) | ja | ja | ja | nein | nein |
| billing.invoice.cancel (Storno/Gutschrift) | ja | ja | nein | nein | nein |
| billing.discount (Rabatt) | ja | ja | bis 10 % | nein | nein |
| cash.manage (Barkasse, Kassenbuch) | ja | ja | ja | nein | lesen |
| pricelists.write (Preislisten, Artikel) | ja | ja | nein | nein | nein |
| rooms.write (Zimmer-Stammdaten) | ja | ja | nein | nein | nein |
| cards.view / cards.delete (Kartendaten vollständig sehen, löschen) | ja | ja | nein | nein | nein |
| guests.delete (Kartei löschen) | ja | ja | nein | nein | nein |
| housekeeping.lists (Putzliste, Kontrollliste) | ja | ja | ja | ja | nein |
| payroll.run (Akkordlohn-Abrechnung) | ja | ja | nein | ja | lesen |
| imports.run (OTA-Import, Abgleich) | ja | ja | ja | nein | nein |
| day.close (Tagesabschluss auslösen) | ja | ja | ja | nein | nein |
| reports.daily / reports.housekeeping / reports.finance | alle | alle | daily | housekeeping | finance |
| exports.run (Tagesabschluss-PDF, DSFinV-K, Statistik) | ja | ja | Tagesabschluss | nein | ja |
| audit.read | ja | ja | nein | nein | lesen |
| users.admin (Benutzer, Rollen, TSE- und Kassen-Einstellungen) | ja | nein | nein | nein | nein |
| migration.run / backup.restore | ja | nein | nein | nein | nein |
| settings.write | ja | eingeschränkt (keine Nummernkreise, kein TSE) | nein | nein | nein |

Zimmermädchen haben keinen Zugang; sie bekommen gedruckte Listen.

---

## 5. Datenmodell

Alle Tabellen haben `id` (ULID), `created_at`, `updated_at`, `created_by`, `updated_by`. Beträge in Cent (Integer). Zeiten in UTC (ISO-8601). Tage als `YYYY-MM-DD`. Gelöscht wird fachlich nur, wo es die SPEC erlaubt; sonst Status.

| Entität | Kernfelder und Regeln |
| --- | --- |
| Room | number (Text, z. B. „141“), floor, beds, extra_bed_possible, features (JSON), sort_order, active |
| RoomCategory | code (EZ, DZ, DZE, SUITE, …), name, default_occupancy, sort_order, active (nur deaktivieren, nie löschen) |
| RoomBlock | room_id, from, to (erste und letzte gesperrte Nacht, einschließlich), reason (Text), type (OOO = nicht verkaufbar / OOS = eingeschränkt), released_at; OOO-Nächte stehen in RoomNight und zählen nicht als verfügbar; eine OOO-Sperre auf belegtem Zimmer wird abgelehnt |
| RoomNight | room_id (leer = nicht zugeteilter Aufenthalt), date, stay_id oder block_id; eindeutig je Zimmer und Nacht (Überbuchungsschutz, D-058); Anzahl je Nacht ≤ aktive Zimmer |
| Article | code, name, category (lodging, breakfast, fnb, parking, other, misc), price_cents (leer = Preis fehlt), tax_code (D-063), split_tax_code und split_bp (z. B. Frühstück 1500 = 15 % zu 19 %), invoice_text (erscheint nur bei diesem Artikel auf der Rechnung), posting_rule (manual, per_night, per_person_per_night), free_price (Diverses: Preis und Text beim Buchen), active, sort_order |
| TaxRate | code (reduced, standard, zero), percent_bp (700 = 7 %), valid_from, valid_to, label; ein neuer Satz beendet den alten am Vortag; Steuersätze nie hartkodiert |
| PriceList | name, kind (standard, company, event), company_id (nur Firmenliste, D-071), valid_from, valid_to (einschließlich, leer = offen), priority, cancellation_terms (Text), free_cancel_days, late_cancel_rule und late_cancel_bp, noshow_rule und noshow_bp (none, first_night, percent; D-062), active |
| PriceListPeriod | pricelist_id, from, to (einschließlich), weekdays (Maske Mo = 1 … So = 64), category_id, price_cents (je Nacht, inkl. USt), min_stay (optional); keine Überschneidung gleicher Kategorie und Wochentage in einer Liste; die Massenänderung teilt bestehende Perioden |
| Guest | salutation, first_name, last_name, company_id (optional), street, zip, city, country (ISO-2, Pflicht für Statistik = Wohnsitzland), nationality (ISO-2, steuert Meldeschein), birth_date, email, phone, language (de/en), notes, preferences (Text), blocked (bool + Grund), legacy_id |
| Company | name, street, zip, city, country, vat_id (USt-IdNr.), customer_number, billing_email, cost_center, payment_terms (Standard „Zahlbar sofort nach Erhalt der Rechnung.“), notes, search_text, legacy_id; die Firmenpreisliste steht an der Preisliste (D-071) |
| CardData | reservation_id oder guest_id, holder, pan_encrypted, last4, expiry_month, expiry_year, brand, note (z. B. „Booking.com virtuelle Karte, gültig ab …“), created_by; Verschlüsselung AES-256-GCM, Schlüssel aus Konfiguration; nie CVV; Vollanzeige protokolliert |
| Reservation | number (fortlaufend ab 1, ein Zähler für alle; angezeigt mit Kennbuchstaben der Art: E-17 Einzel-, S-17 Sammelreservierung, G-17 Gruppe, D-070), kind (single, multi, group), status (inquiry, option, confirmed, checked_in, checked_out, cancelled, no_show), guest_id (Hauptgast), company_id (optional), source (direct, phone, email, booking_com, hrs, walk_in, offer, other), external_ref (Portal-Buchungsnummer), option_expires (letzter Tag der Option), arrival, departure, adults, children, notes, special_requests, deposit_cents, deposit_due, pricelist_id (leer = automatisch, D-060), cancellation_snapshot (Text und Regeln), cancel_reason, cancelled_at, cancellation_fee_cents, noshow_fee_cents, created_from_offer_id, legacy_id |
| Stay | reservation_id, room_id (nullable bis Zuteilung), category_id (gewählte Kategorie), arrival, departure, adults, children, guest_ids (Mitreisende), status (wie Reservation, je Zimmer), breakfast_count (Personen je Nacht), folio_id (Hauptkonto) |
| StayNightPrice | stay_id, date, price_cents (leer = kein Preis, Warnung), source (pricelist, manual, import), pricelist_id, note; eine Zeile je Nacht |
| GroupBlock | reservation_id, category_id, date, quantity, picked_up; Kontingent je Nacht |
| Offer | number, status (draft, sent, accepted, declined, expired), guest_id/company_id, arrival, departure, category_id, rooms, price_cents je Nacht, articles (JSON), text_blocks (JSON), valid_until, sent_at, pdf_document_id, reservation_id (nach Annahme) |
| Folio | stay_id oder reservation_id (Master), name (z. B. „Firma“, „Gast“), debtor_type (guest, company), debtor_id, status (open, closed), split_rule (optional: Artikelkategorien, die automatisch hierher gebucht werden) |
| FolioLine | folio_id, date (Hoteldatum), article_id, description (Artikelname + Rechnungstext), quantity, unit_price_cents, tax_rate_id, tax_split, amount_cents, posted_by, source (manual, night_audit, transfer, import), transferred_from_line_id, void (bool, mit Gegenbuchung statt Löschen) |
| Payment | folio_id, date, method (bar, ec, visa, mastercard, amex, transfer, voucher, deposit), amount_cents, reference (Terminal-Belegnummer: in Version 1 von Hand, in Phase 2 aus der ZVT-Antwort), provider (manual, zvt), cash_session_id (bei bar), tse_transaction_id |
| Invoice | number (aus NumberRange), type (invoice, credit_note), status (draft, finalized, cancelled, paid), folio_ids (JSON), recipient_snapshot (Name, Anschrift, USt-IdNr.), issue_date, service_from, service_to, lines_snapshot (JSON), totals_by_tax (JSON), total_gross_cents, paid_cents, due_date, payment_terms_text, cancels_invoice_id (bei Gutschrift), cancelled_by_invoice_id, pdf_document_id, zugferd_embedded (bool), tse_transaction_id, finalized_at, finalized_by, legacy_number. Nach `finalized` sind alle Felder außer status/paid_cents/cancelled_by_invoice_id unveränderbar (Trigger) |
| NumberRange | key (reservation; ab M5 invoice, ab M6 offer), format mit Platzhaltern ({type}, {n}, {n:5}, {YYYY}, {YY}), next_number (kann nicht verkleinert werden), year_reset, last_year; Vergabe in der Transaktion des Vorgangs (lückenlos); Rechnungsnummer: Format und Startwert aus VelCOM übernehmen |
| Document | kind (invoice, credit_note, offer, confirmation, cancellation, group_confirmation, registration_form, terms, list, report), related_type/related_id, file_path (PDF im Archivordner), sha256, template_version, created_at; Dateien im Archiv werden nie überschrieben |
| DocumentTemplate | kind, language (de/en), name, html (mit Platzhaltern), css, version, active; Vorlagen sind im Programm editierbar, jede Änderung erzeugt eine neue Version |
| TextBlock | key, language, text; Bausteine für Angebote und Mails |
| EmailOutbox | to, cc, subject, body, attachments (document_ids), status (queued, sent, failed), attempts, last_error, sent_at, related_type/related_id |
| Signature | stay_id, kind (terms, registration_form), signer_name, image (PNG), signed_at, document_id (PDF), device_token |
| CashSession | opened_at, opened_by, opening_balance_cents, closed_at, closed_by, counted_cents (Zählprotokoll JSON je Stückelung), difference_cents, status |
| CashMovement | cash_session_id, kind (income, expense, deposit_in, withdrawal), amount_cents, reason, payment_id (bei Einnahme aus Rechnung), tendered (JSON Stückelung angenommen), change (JSON Stückelung zurück), tse_transaction_id |
| TseTransaction | provider (fiskaly, fake), client_id, tx_number, signature_counter, start_time, end_time, signature, process_type, process_data, state (signed, failed, pending_resend), related_type/related_id; bei Ausfall `failed` mit Fehlertext und Nachmeldung |
| RoomStatus | room_id, date (Hoteldatum), status (dirty, clean, blocked), cleaning_type (departure, stayover, interim, deep), set_by (system, user) |
| HousekeepingList | date, created_at, created_by, status (draft, printed), assignments (JSON: Zimmermädchen → Zimmer + Reinigungsart + Akkordwert), printed_at; nach Druck nur noch per Kopie änderbar |
| Housekeeper | name, active, default_share (optional) |
| CleaningType | code (departure, stayover, interim, deep), name, interval_days (für interim), sort_order |
| PieceRate | cleaning_type_id, category_id (Zimmertyp), rate_cents, valid_from |
| PayrollPeriod | month, housekeeper_id, lines (JSON: Datum, Zimmer, Reinigungsart, Satz), total_cents, generated_at, document_id |
| ImportBatch | kind (booking_pdf, hrs_pdf, booking_list, hrs_list), file_name, uploaded_by, status, parsed (JSON), result (JSON) |
| ImportMatch | batch_id, external_ref, reservation_id (optional), diff (JSON), action (create, cancel, update, ignore), resolved_by |
| LegacyImportLog | run_at, source_file, entity, imported, skipped, errors (JSON), report_document_id |
| User | login (eindeutig, klein geschrieben), password_hash (Argon2id), display_name, role_id, active, last_login_at, must_change_password (Startpasswort oder Reset: bis zum Wechsel keine Rechte, D-037); nie löschen, nur deaktivieren; der letzte aktive Benutzer mit `users.admin` ist geschützt |
| Role | key (admin, manager, reception, housekeeping_lead, accounting; leer bei eigenen Rollen), name, permissions (JSON-Liste der Codes), is_system; die Rolle Admin behält immer `users.admin` |
| Session | token_hash (SHA-256 des Cookie-Werts), user_id, last_seen_at, ip, user_agent, revoked_at; kein Ablauf, endet durch Abmelden, Deaktivieren oder Passwort-Reset (D-029) |
| LoginThrottle | key (Login), failed_count, last_failed_at, locked_until; 5 Fehlversuche innerhalb von 15 Minuten → 1 Minute Sperre |
| BackupRun | started_at, finished_at, kind (schedule, manual, pre_migration), status (ok, failed), target (primary, secondary), file_path, size_bytes, sha256, error |
| AuditLog | at, user_id, entity_type, entity_id, action, before (JSON), after (JSON), ip; nur INSERT erlaubt |
| Setting | key, value (JSON), updated_by; Firmendaten (`company.profile`), Steuersätze, Nummernkreise, E-Mail-Server, TSE, Backup-Ziele (`backup.config`: Uhrzeit, Aufbewahrung, zweites Ziel), Tablet-Token, Housekeeping-Regeln |
| HotelDate | Einzelzeile (CHECK auf die feste id): business_date (Spalte heißt nicht current_date, weil das in SQLite und PostgreSQL ein Schlüsselwort ist), last_closed_at, last_closed_by |

---

## 6. Module

Jedes Modul beschreibt Zweck, Anwendungsfälle, Regeln, Oberflächen, Drucke/Berichte und Ereignisse. Rechte siehe Abschnitt 4.

### 6.1 Stammdaten & Artikel (`rooms`, `articles`)
- Zimmer anlegen/ändern (Nummer, Etage, Betten, Zustellbett, Ausstattung, Sortierung, aktiv). Seed: 40 Zimmer 1–39 und 141.
- Zimmer sperren (RoomBlock) mit Grund, Zeitraum, Typ; gesperrte Zimmer erscheinen im Zimmerplan schraffiert und sind nicht buchbar (OOO) bzw. nur mit Warnung (OOS).
- Kategorien verwalten; jedes Zimmer ist in jeder Kategorie belegbar (keine feste Zimmer-Kategorie-Zuordnung).
- Artikel verwalten: Name, Artikelkategorie, Preis, Steuersatz, optionale Steueraufteilung, Rechnungstext, Buchungsregel (manuell / je Nacht / je Person je Nacht), aktiv. Artikel „Diverses“: Preis und Text werden beim Buchen eingegeben.
- Seed-Artikel: Logis (7 %, per_night), Frühstück (85/15, per_person_per_night, Preis offen), Parken (19 %), Hund (7 % als Beherbergungsnebenleistung? Nein: 19 %, Entscheidung D-012), Zustellbett (7 %), Minibar (19 %), Getränk (19 %), Tagungspauschale (19 %), Gutschein-Einlösung, Diverses.
- Ereignisse: article.changed, room.changed.

### 6.2 Preislisten (`pricelists`)
- Preislisten mit Gültigkeitszeitraum und Priorität; Perioden je Kategorie mit Preis je Nacht und Wochentagsmaske (z. B. Mo–Do anders als Fr–So); Messe- oder Ereigniswochen als eigene Preisliste mit höherer Priorität.
- Firmenpreislisten: einer Firma zugeordnet; wird automatisch gezogen, wenn die Reservierung eine Firma hat.
- Preisauflösung je Nacht: höchste Priorität gewinnt → Periode passt zu Datum, Wochentag, Kategorie (und Mindestaufenthalt) → Preis. Kein Treffer: Warnung, Preis manuell. Die Reservierung hat „automatisch“ (alle passenden Listen) oder eine fest gewählte Liste (D-060). Von Hand gesetzte Preise bleiben beim Verschieben erhalten (D-061).
- Stornobedingungen und No-Show-Regel hängen an der Preisliste und werden in die Reservierung kopiert (Snapshot).
- Oberfläche: Kalenderansicht der Preise je Kategorie (Monat), Massenänderung für Zeitraum, Kopieren einer Preisliste.
- Bericht: Preislisten-Übersicht (PDF).

### 6.3 Reservierung & Zimmerplan (`reservations`)
- Zimmerplan: Zeitstrahl Zimmer (Zeilen) × Tage (Spalten); Zoom 1 Woche bis 3 Monate; heute markiert; Farben nach Status; Hover zeigt Gast, Kategorie, Preis, Notiz; Drag & Drop verschiebt (Zimmer/Datum), Ziehen am Rand verlängert/verkürzt; jede Aktion prüft Verfügbarkeit in einer Transaktion und schreibt Audit.
- Schnellanlage: Klick auf freie Zelle → Dialog mit Gastsuche (Dubletten), Kategorie, Preisliste (vorbelegt), Personen, Frühstück ja/nein + Anzahl, Quelle, Notiz; Preis je Nacht wird angezeigt und ist änderbar.
- Status-Übergänge: inquiry → option (mit Ablaufdatum, Standard 7 Tage) → confirmed → checked_in → checked_out; jederzeit cancelled (mit Grund, Stornogebühr nach Bedingungen vorgeschlagen); confirmed → no_show (nach Anreisetag, Gebühr nach Regel). Abgelaufene Optionen erscheinen im Cockpit als Aufgabe, werden nicht automatisch storniert.
- Überbuchungsschutz: Ein Zimmer kann je Nacht nur einen Aufenthalt haben (Unique-Constraint auf Zimmer × Nacht in einer Belegungstabelle, gefüllt in derselben Transaktion). Nicht zugeteilte Aufenthalte zählen gegen die Hauskapazität (D-058). Kategoriespiegel zeigt freie Zimmer je Tag (aktive Zimmer minus Sperren minus Belegung) und gebuchte je Kategorie (D-059).
- Reservierungsnummer: fortlaufend ab 1 mit Kennbuchstabe der Art (E Einzel-, S Sammelreservierung, G Gruppe); die Zahl bleibt, der Buchstabe folgt der Art (D-070). Suche findet die Zahl mit und ohne Buchstabe.
- Gruppen: Reservierung mit Kontingent je Kategorie und Nacht; Rooming-Liste (Gäste je Zimmer, Import aus CSV/XLSX); Abruf reduziert das Kontingent; Master-Konto für Sammelrechnung; Gruppenbestätigung als Dokument.
- Warteliste: Anfrage ohne Zimmer; Hinweis im Cockpit, wenn ein passendes Zimmer frei wird (Storno).
- Anzahlung: Betrag und Fälligkeit an der Reservierung; Zahlung wird als Payment „deposit“ auf dem Konto gebucht und bei der Rechnung verrechnet.
- Buchungsjournal: chronologische Liste aller Reservierungsänderungen (aus Audit) mit Filter Zeitraum/Benutzer/Quelle; druckbar.
- Ereignisse: reservation.created/changed/cancelled/checked_in/checked_out.

### 6.4 Gästekartei & Firmen (`guests`)
- Personenprofile mit Dublettenprüfung beim Anlegen (Name + Geburtsdatum oder E-Mail oder Telefon → Vorschlag „Vorhandenen Gast verwenden“); Zusammenführen zweier Karteien (Manager).
- Aufenthaltshistorie, Umsatz gesamt und je Jahr, Präferenzen, Notizen, Sperrvermerk mit Grund (Warnung bei Reservierung), Dokumente (unterschriebene AGB, Meldescheine, Rechnungen).
- Wohnsitzland Pflichtfeld (Statistik), Staatsangehörigkeit Pflichtfeld (Meldeschein), Sprache (steuert Dokumentsprache).
- Firmen: Anschrift, USt-IdNr., Kundennummer, Rechnungs-E-Mail, Kostenstelle, Firmenpreisliste, Zahlungsbedingung (Standard „sofort nach Erhalt“), Ansprechpartner (Gäste mit Firmenbezug), Umsatzhistorie.
- Kartendaten: an der Reservierung (Garantie) oder am Gast; manuelle Erfassung (Nummer, Ablauf, Inhaber, Notiz); Anzeige maskiert (**** **** **** 1234); Vollanzeige per Klick mit Recht `cards.view`, protokolliert; Löschbutton (`cards.delete`); nie Prüfziffer (Feld existiert nicht).
- Löschen einer Kartei (`guests.delete`): nur wenn keine festgeschriebenen Rechnungen daran hängen; sonst Anonymisierung (Name → „Gelöschter Gast“, Kontaktdaten entfernt, Rechnungen bleiben). Keine automatischen Fristen.
- DSGVO-Auskunft: Export aller Daten eines Gastes als PDF/JSON.
- Bericht „Karteien ohne Aufenthalt seit X Jahren“ als Entscheidungshilfe zum Aufräumen.

### 6.5 Angebote (`offers`)
- Angebot erstellen aus Anfrage, aus dem Zimmerplan (Zeitraum markieren) oder frei: Gast/Firma, Zeitraum, Kategorie, Zimmeranzahl, Preis je Nacht (aus Preisliste, änderbar), Artikel (Frühstück, Parken, …), Textbausteine (Begrüßung, Leistungen, Stornobedingungen, Schluss), AGB-Verweis, Gültigkeitsdatum.
- PDF im eigenen Layout; E-Mail-Versand direkt aus dem Programm (Vorlage „Angebot“, Anhang PDF); Status sent.
- Nachverfolgung: Cockpit-Aufgabe „Angebot läuft in 2 Tagen ab“; Status accepted/declined/expired von Hand oder automatisch (expired nach Gültigkeit).
- „Angebot annehmen“ erzeugt die Reservierung mit allen Werten (Status confirmed oder option, wählbar) und verknüpft beide.
- Angebotsnummernkreis eigenständig.

### 6.6 Front Office (`frontoffice`)
- Listen (alle als Bildschirmansicht und Druck, manuell): Anreise heute/morgen, Abreise heute, Inhouse, Frühstücksliste (Personen je Zimmer, Zeitraum), Zimmerstatusliste, offene Optionen, Walk-in-freie Zimmer.
- Check-in: Zimmer zuweisen (Vorschlag nach Kategorie und Sauberkeit), Gastdaten prüfen, Kartendaten optional, Unterschrift AGB am Tablet (Pflicht für jeden Gast, überspringbar nur mit Grund), Meldeschein nur bei nicht-deutscher Staatsangehörigkeit (am Tablet ausfüllen/bestätigen und unterschreiben, Ausweis vorlegen lassen – Hinweis), Frühstück bestätigen, Status checked_in; Druck Meldeschein optional.
- Unterschriften-Tablet: Der PC erzeugt einen Token-Link (`/sign/<token>`, 10 Minuten gültig), das Tablet zeigt das Dokument (AGB-Text oder vorbefüllter Meldeschein), Unterschrift per Finger, „Fertig“; der PC sieht sofort das Ergebnis; PDF mit Unterschrift, Zeitstempel und Dokumentversion wird am Aufenthalt archiviert.
- Walk-in: Reservierung + Check-in in einem Dialog.
- Zimmerwechsel: Nächte ab Datum auf neues Zimmer; Verfügbarkeit geprüft; Housekeeping bekommt beide Zimmer in die Liste.
- Verlängern/verkürzen: Preis je neue Nacht aus Preisliste; gebuchte Logis bleibt.
- No-Show: nach Anreisetag; Gebühr nach Regel als FolioLine vorgeschlagen; Rechnung optional.
- Check-out: Konto prüfen, Rechnung erstellen/festschreiben, Zahlung buchen, Status checked_out, Zimmer auf dirty/departure.
- Tagesabschluss (Knopf, Recht `day.close`, ab 0 Uhr des Folgetags erlaubt): 1) Prüfungen (Anreisen ohne Check-in → Warnung/No-Show-Vorschlag; Abreisen ohne Check-out → Warnung; offene Kassensitzung → Zählprotokoll verlangen), 2) Logis und Frühstück für alle Inhouse-Aufenthalte für das Hoteldatum buchen (FolioLine source night_audit, idempotent je Aufenthalt und Nacht), 3) Zimmerstatus für den neuen Tag ableiten, 4) Kassensitzung schließen, DSFinV-K-Tagesabschluss an TSE-Anbieter melden, 5) Tagesabschluss-Bericht erzeugen (PDF mit Vorschau: Umsatz je Artikelkategorie und Steuersatz, Zahlungen je Zahlart × Steuersatz in der heutigen Excel-Struktur, Belegung, Anreisen/Abreisen, offene Posten, Kassenbestand), 6) Hoteldatum +1. Der Lauf ist protokolliert und kann für ein Hoteldatum nur einmal laufen.
- Ereignisse: day.closed, stay.room_changed.

### 6.7 Kasse & Rechnung (`billing`, `cash`)
**Konten**
- Jeder Aufenthalt hat ein Hauptkonto; weitere Konten anlegbar (Name, Debitor); Split-Regel nach Artikelkategorie (z. B. Logis → Firma, Rest → Gast); Zeilen zwischen Konten verschieben (Audit).
- Buchen: Artikel wählen, Menge, Preis (vorbelegt, änderbar mit Recht), Text (Artikel-Rechnungstext vorbelegt, ergänzbar), Datum (Hoteldatum vorbelegt). Storno einer Zeile = Gegenbuchung, nie Löschen.
- Rabatt: Prozent oder Betrag auf Zeile oder Konto; Rezeption bis 10 %, darüber Manager.
- Zahlungen: Zahlart, Betrag, Referenz (Terminal-Belegnummer von Hand), bei Bar: Kassensitzung Pflicht und Wechselgeldrechner.

**Rechnungen**
- Rechnung aus einem oder mehreren Konten (Sammelrechnung über mehrere Zimmer/Aufenthalte/Reservierungen desselben Debitors; Gruppierung je Aufenthalt mit Zwischensumme).
- Entwurf: Empfänger (Gast oder Firma, Anschrift editierbar), Positionen (aus Konten, sortiert nach Datum), Texte (Kopf/Fuß), Sprache; Vorschau als PDF; alles änderbar.
- Festschreiben: Pflichtangaben prüfen (§ 14 UStG), Nummer aus Nummernkreis ziehen (Transaktion), Positionen und Empfänger als Snapshot einfrieren, Summen je Steuersatz berechnen, PDF erzeugen und archivieren, bei Empfänger mit Firma/USt-IdNr. ZUGFeRD-XML (EN-16931-Profil) erzeugen, validieren (XSD + Profilregeln) und einbetten (PDF/A-3), TSE-Signatur holen, E-Mail-Versand anbieten.
- Danach: keine Änderung. Korrektur = Storno (Gutschrift über den vollen Betrag, referenziert das Original, eigene Nummer aus demselben Kreis) + neue Rechnung aus den wieder freigegebenen Konten. „Rechnung ändern“ in der Oberfläche führt genau diesen Weg mit einem Klick.
- Zwischenrechnung/Proforma: Dokument ohne Nummer, deutlich als „Proforma“ gekennzeichnet.
- Zahlungsstatus: offen, teilbezahlt, bezahlt; Zahlungsziel sofort nach Erhalt; Debitorenliste mit Alter, Mahnstufen 1–3 mit Mahnschreiben (Vorlage), Mahngebühr konfigurierbar.
- Rechnungsarchiv: Suche nach Nummer, Name, Zeitraum, Betrag, Status; PDF öffnen/drucken/erneut senden; Rechnungsjournal (chronologisch, mit Storni) als PDF/Excel.
- Nummernkreis: Fortführung aus VelCOM; Startwert und Format in den Einstellungen; Jahreswechsel nach VelCOM-Logik (D-009).

**Barkasse**
- Kassensitzung je Schicht: öffnen mit Anfangsbestand, Bewegungen (Einnahme aus Rechnung, Ausgabe mit Grund und Beleg, Einlage, Entnahme), schließen mit Zählprotokoll je Stückelung, Differenz ausgewiesen; Kassenbericht je Sitzung (PDF).
- Wechselgeldrechner: Rechnungsbetrag → angenommene Scheine/Münzen eintippen oder antippen → Rückgeld mit vorgeschlagener Stückelung; beides wird gespeichert.
- Kassenbuch: alle Bewegungen chronologisch, Saldo, Export PDF/Excel.
- Barrechnung auf dem Zimmer: Rezeption öffnet ein neues Konto am Aufenthalt, bucht Artikel, erstellt die Rechnung, Zahlart Bar, Wechselgeld, fertig.

**TSE (KassenSichV)**
- Adapter-Interface `TseProvider` mit `startTransaction`, `finishTransaction`, `cancelTransaction`, `exportTar`, `health`; Implementierungen `FiskalyTseProvider` und `FakeTseProvider` (Tests, Entwicklung).
- Jede festgeschriebene Rechnung/Gutschrift und jede Kassenbewegung ist ein Vorgang mit Prozessdaten nach „Kassenbeleg-V1“ (Belegtyp, Beträge je Steuersatz, Zahlarten). Signatur, Zähler, Zeit und Seriennummer werden gespeichert und auf dem Beleg gedruckt (Text und QR-Code).
- Ausfall: Vorgang wird mit `failed` gespeichert, Beleg trägt „TSE ausgefallen“, Nachmeldung automatisch bei nächster Verbindung; Ausfallprotokoll als Bericht.
- DSFinV-K: Tagesabschluss meldet den Kassenabschluss an den fiskaly-DSFinV-K-Dienst; Export je Zeitraum als Download (`exports.run`).
- Einstellungen (nur Admin): API-Schlüssel, Client-ID, TSS-ID, Inbetriebnahmedatum; Hinweis auf Kassenmeldung ans Finanzamt (ELSTER) binnen eines Monats.

### 6.8 Dokumente & E-Mail (`documents`)
- Dokumentarten: Rechnung, Gutschrift, Sammelrechnung, Proforma, Angebot, Reservierungsbestätigung, Stornobestätigung, Gruppenbestätigung, Meldeschein, AGB-Blatt, Mahnung, alle Listen und Berichte.
- Vorlagen: HTML + CSS mit Platzhaltern (`{{guest.name}}`, `{{stay.arrival|date}}`, Schleifen für Positionen), Sprache de/en, Versionen; Editor im Programm mit Vorschau und Testdaten; Standardvorlagen werden mitgeliefert (siehe Abschnitt 8).
- Rendering: HTML → PDF über Chromium (A4, Druckränder, Seitenzahlen, Wiederholkopf bei Tabellen).
- Firmendaten (Logo, Anschrift, Bank, Steuernummer/USt-IdNr., Handelsregister, Geschäftsführung) kommen aus den Einstellungen in alle Vorlagen.
- E-Mail: SMTP-Einstellungen (Server, Port, TLS, Benutzer, App-Passwort, Absender, BCC-Kopie ans Hotel-Postfach); Vorlagen je Dokumentart und Sprache; Vorschau vor dem Senden; Ausgangs-Warteschlange mit Wiederholung (3 Versuche), Status am Dokument sichtbar; Sendeprotokoll je Gast/Reservierung.
- Massenaktion: Bestätigungen für alle Anreisen eines Tages erneut senden.

### 6.9 OTA-Import & Abgleich (`imports`)
- Upload einer Buchungsbestätigung (PDF) von Booking.com oder HRS; alternativ E-Mail-Text einfügen. Quelle wird erkannt (Kopf/Absender).
- Parser je Quelle (regelbasiert, mit Tests gegen Beispiel-PDFs aus `docs/samples/`): Buchungsnummer, Gastname, Anschrift, Land, E-Mail/Telefon, Anreise, Abreise, Zimmeranzahl/-typ, Personen, Preis gesamt und je Nacht, Frühstück ja/nein, Zahlungsart (z. B. virtuelle Karte mit Nummer, Ablauf, „gültig ab“), Stornobedingungen, Bemerkungen.
- Prüfbildschirm: alle erkannten Felder mit Vertrauen (sicher/prüfen), Kategorie und Preisliste zuordnen, Dublettenprüfung über Buchungsnummer und Gastname, dann „Reservierung anlegen“ (Quelle booking_com/hrs, external_ref); Kartendaten landen verschlüsselt an der Reservierung.
- Abgleich: Upload der Reservierungsübersicht aus dem Booking.com-Extranet bzw. HRS (CSV/XLSX); Abgleich über Buchungsnummer, sonst Name + Anreise; Ergebnis als Tabelle: passt / fehlt im PMS / im Portal storniert, im PMS aktiv / Datum weicht ab / Preis weicht ab / Personen weichen ab; je Zeile Aktion (anlegen, stornieren, übernehmen, ignorieren) mit Bestätigung; Protokoll des Abgleichs.
- Unbekanntes Format: Hinweis und Rohtext-Ansicht zum manuellen Übernehmen; kein Erraten.

### 6.10 Housekeeping & Akkordlohn (`housekeeping`)
- Zimmerstatus je Hoteldatum: aus Abreisen (departure), Bleibern (stayover), Zwischenreinigung nach Intervall (interim, Standard alle 3 Nächte, konfigurierbar), Grundreinigung von Hand (deep), gesperrte Zimmer (blocked). Rezeption kann Status von Hand setzen.
- Putzliste des Tages: Programm schlägt die Zimmer mit Reinigungsart vor; Zuteilung an Zimmermädchen manuell (Drag & Drop) oder automatisch nach Anzahl oder nach Akkordwert (Summe möglichst gleich); Ausnahmen (nicht stören, Late Check-out, Zustellbett, Hund, VIP) aus der Reservierung auf der Liste; Druck je Zimmermädchen (A5 oder A4) plus Gesamtübersicht; nach dem Druck ist die Liste archiviert, Änderungen erzeugen eine neue Version.
- Kontrollliste: alle Zimmer des Tages mit Reinigungsart und Zuständiger, Spalten zum Abhaken von Hand; nur Druck, keine Rückmeldung ins System.
- Akkordsätze: je Reinigungsart × Zimmerkategorie (Zimmertyp laut Belegung) mit Gültigkeitsdatum; Werte kommen von Mike (OPEN-QUESTIONS), Seed mit Platzhaltern.
- Monatsabrechnung: je Zimmermädchen aus dem Listenarchiv (gedruckte Listen zählen; nachträgliche Korrekturen über eine Korrekturliste); Summe je Reinigungsart und gesamt (brutto Akkord); PDF und Excel; Gesamtübersicht für die Lohnbuchhaltung.
- Ereignisse: room.status_changed, housekeeping.list_printed.

### 6.11 Berichte & Statistik (`reports`)
Alle Berichte: Zeitraum wählbar, Bildschirm, PDF mit Druckvorschau, Excel. Kennzahlen:
- Belegung = belegte Zimmernächte / verfügbare Zimmernächte (40 × Tage minus OOO-Nächte).
- ADR = Logis-Umsatz netto / belegte Zimmernächte. RevPAR = Logis-Umsatz netto / verfügbare Zimmernächte.
- Berichte: Belegung je Tag/Monat/Jahr; Umsatz je Artikel, Artikelkategorie, Zahlart, Steuersatz; gebuchte Zimmer je Zeitraum und Kategorie; Quellen (Booking, HRS, direkt, Firma, Angebot); Firmenumsätze; Stornoquote und No-Shows; Vorjahresvergleich; Prognose (gebuchte Nächte und Logis für die nächsten 90 Tage); Anreise-/Abreise-Statistik; Debitoren nach Alter; Kassenbuch; Buchungsjournal; Rechnungsjournal; Preislisten-Übersicht; Manager-Report (Tagesblatt mit den Kernzahlen).
- Beherbergungsstatistik für IT.NRW: je Monat Ankünfte und Übernachtungen nach Wohnsitzland der Gäste (Ankunft im Anreisemonat, Übernachtungen je Nacht im Monat; Kinder zählen mit; Betten laut Stammdaten); Ausgabe als Tabelle zum Übertragen in IDEV und als Excel.
- Tagesabschluss-Bericht (siehe 6.6) ist auch nachträglich je Datum abrufbar.

### 6.12 Benutzer, Rollen, Audit (`users`)
- Anmeldung mit Login und Passwort; Sitzung bleibt bis zum Abmelden, auch über einen Neustart des Browsers; kein automatischer Timeout; Abmelden-Knopf prominent (Schichtwechsel).
- Neue Benutzer und Passwort-Reset: Der Admin vergibt ein Startpasswort, das bei der ersten Anmeldung geändert werden muss; ein Reset meldet alle Sitzungen des Benutzers ab. Passwörter mindestens 8 Zeichen.
- Die Installation legt den Benutzer `admin` mit Einmal-Passwort an (einmal in der Konsole angezeigt).
- Benutzerverwaltung (Admin): anlegen, Rolle, Passwort zurücksetzen, deaktivieren (nie löschen, Audit-Bezug).
- Rollen: Standardrollen laut Abschnitt 4; Rechte je Rolle änderbar (Admin).
- Audit-Log: Ansicht mit Filter (Zeitraum, Benutzer, Entität, Aktion), Vorher/Nachher-Ansicht; Export.
- Login-Ratenbegrenzung (5 Fehlversuche → 1 Minute Sperre).

### 6.13 Einstellungen (`settings`)
- Firmendaten und Briefkopf; Steuersätze; Nummernkreise (Rechnung mit Startwert aus VelCOM, Reservierung, Angebot, Gast); Zahlarten; Artikel; Kategorien; Preislisten; Housekeeping (Zimmermädchen, Reinigungsarten, Intervalle, Akkordsätze); Dokumentvorlagen und Textbausteine; E-Mail-Server; TSE; Backup-Ziele; Tablet (Token-Laufzeit); AGB-Text (Versionen).
- Jede Änderung protokolliert; Einstellungen exportierbar/importierbar (JSON) für Neuinstallation.

### 6.14 Altdaten-Migration (`migration`)
- Kommandozeilen-Skript `pnpm migrate:legacy -- <datei>` plus Oberfläche (Admin): Datei auswählen, Analyse (erkannte Tabellen, Felder, Zeilenzahl), Feldzuordnung bestätigen, Probelauf (ohne Schreiben) mit Bericht, Echtlauf.
- Umfang: Gäste und Firmen (mit Dublettenzusammenführung nach Name + Anschrift), Reservierungen und Aufenthalte (alle, auch vergangene; Status abgeleitet), Rechnungen (als Altbestand: Nummer, Datum, Empfänger, Beträge je Steuersatz, Positionen soweit vorhanden, Kennzeichen `legacy`, unveränderbar, ohne TSE), Artikel/Preise soweit zuordenbar, Zimmer.
- Format der alten Datei ist unbekannt, bis die Testdatei vorliegt (OPEN-QUESTIONS N5). Skript modular: Reader je Format (dBase/DBF, CSV, Access/MDB, SQLite, proprietär) hinter einem Interface; Zeichensatz (CP1252/850) beachten.
- Abgleich nach dem Import: Summen (Anzahl Gäste, Reservierungen, Rechnungen, Umsatz je Jahr) alt gegen neu im Bericht; Rechnungsnummernkreis setzt beim höchsten Altwert + 1 auf.
- Import mehrfach ausführbar (idempotent über legacy_id).

### 6.15 Terminal-Anbindung (Phase 2, Vorbereitung in Version 1)
Ziel: Beim Kassieren schickt das Programm den Betrag an das Kartenterminal, der Gast hält die Karte hin, das Ergebnis kommt zurück und die Zahlung wird automatisch verbucht. Niemand tippt den Betrag am Gerät ein.
- Weg: ZVT-Protokoll über das Hotel-WLAN/LAN; das Terminal läuft im ZVT-Modus mit fester IP (Port üblicherweise 5577); Nexi schaltet die Kassenanbindung frei (OQ-14).
- Ablauf: Zahlung mit Kartenzahlart erfassen → „An Terminal senden“ → Terminal zeigt Betrag, Gast zahlt → Antwort (OK/Abbruch, Belegnummer, Kartenart) → Payment mit `provider = zvt` und `reference` = Belegnummer; bei Abbruch keine Zahlung. Zeitüberschreitung und Verbindungsfehler werden angezeigt, die Zahlung kann dann von Hand gebucht werden.
- Es werden nie Kartennummern vom Programm an das Terminal übertragen; gespeicherte Kartendaten (D-013) bleiben reine Notiz. Kein Zahlungs-Gateway, kein Zahlungslink, keine Tokenisierung (D-027).
- Später auf demselben Weg möglich, falls Nexi es freischaltet: Vorautorisierung beim Check-in und Buchung des Endbetrags beim Check-out, ohne dass die Karte ein zweites Mal gebraucht wird; dafür ist eine Tabelle `Authorization` (reservation_id, reference, amount_cents, status, expires_at) vorgesehen, die erst in Phase 2 angelegt wird.
- Version 1 bereitet nur das Interface `TerminalProvider` (`charge(amount) → result`) mit Fake-Implementierung und das Feld `Payment.provider` vor.

### 6.16 Backup & Betrieb
- Täglich um 03:00 (konfigurierbar) und vor jeder Migration: konsistente SQLite-Kopie (`VACUUM INTO`), Dokumentarchiv-Ordner synchronisieren, Einstellungen-Export; Ziel 1: Backup-Ordner auf dem PC, 30 Tage Rotation; Ziel 2 optional (USB-Pfad oder Cloud-Ordner). Verschlüsselungsschlüssel für Kartendaten liegt nicht im Backup.
- Wiederherstellung über die Oberfläche (Admin): Backup wählen, Prüfsumme prüfen, Dienst neu starten; einmal pro Monat als Übung (Cockpit-Erinnerung).
- Dienst: Windows-Dienst mit Autostart; Logdateien mit Rotation; Gesundheitsseite `/health` (DB, Speicherplatz, letzte Sicherung, TSE-Status, E-Mail-Warteschlange); `/api/health` ohne Anmeldung nur mit Zustand (keine Pfade, keine Daten).
- Datenordner `C:\ProgramData\AscotPMS\` mit `db`, `archive`, `backups`, `logs` und `config.json` (Port, Adresse; ab M3 Kartendaten-Schlüssel), D-033. Eine Sicherung ist ein Ordner `backups/JJJJ-MM-TT_hhmmss/` mit Datenbank, `settings.json` und `manifest.json` (Prüfsumme); das Archiv wird nach `backups/archive/` abgeglichen. Ist die Sicherung fällig, während der PC aus war, wird sie beim nächsten Start nachgeholt.
- Update: Installer-Skript (Build, Migrationen, Dienst-Neustart) mit vorherigem Backup.

---

## 7. Rechtsregeln (Zusammenfassung, Stand 30.11.2026)

| Thema | Regel im Programm |
| --- | --- |
| Rechnungs-Pflichtangaben (§ 14 UStG) | Festschreibung nur mit vollständigen Angaben; Kleinbetragsrechnung bis 250 € brutto erlaubt reduzierte Angaben |
| Umsatzsteuer | Logis 7 %, Speisen 7 %, Getränke 19 %, Sonstiges 19 %; Frühstück eigener Artikel mit Aufteilung 85/15 (konfigurierbar); Steuersätze mit Gültigkeitsdatum |
| GoBD | Unveränderbarkeit festgeschriebener Rechnungen und Kassenvorgänge, Audit-Log, Verfahrensdokumentation (`docs/VERFAHRENSDOKU.md`), Export aller steuerrelevanten Daten |
| E-Rechnung | Pflicht für das Hotel ab 1.1.2027 (Umsatz über 800.000 €): jede Rechnung an ein Unternehmen als ZUGFeRD (EN 16931) |
| KassenSichV | Jede festgeschriebene Rechnung und Kassenbewegung TSE-signiert (Cloud-TSE), Belegangaben, DSFinV-K-Export, Kassenmeldung ans Finanzamt vor Go-live |
| Kartendaten | Nur Nummer, Ablauf, Inhaber; nie CVV; verschlüsselt; Zugriff beschränkt und protokolliert; Löschbutton; Freigabe laut Nexi-Händlervertrag (PCI DSS) klären |
| Meldeschein | Nur bei nicht-deutscher Staatsangehörigkeit; Pflichtfelder laut BMG; Unterschrift am Tablet; keine automatische Löschung (D-042, Klärung OQ-23) |
| AGB | Unterschrift jedes Gastes am Tablet beim Check-in; AGB-Text mit Versionen; PDF am Aufenthalt |
| Beherbergungsstatistik | Monatsbericht Ankünfte/Übernachtungen nach Wohnsitzland |
| DSGVO | Auskunft/Export, manuelles Löschen/Anonymisieren, Zugriffskontrolle, keine automatischen Fristen (D-042) |
| Kurtaxe | Keine in Remscheid |

---

## 8. Oberfläche und Dokumente

**Cockpit (Startseite):** Anreisen heute (mit Check-in-Knopf), Abreisen heute (mit Check-out-Knopf), Inhouse-Zahl, freie Zimmer heute je Kategorie, Aufgaben (Optionen abgelaufen, Angebote laufen ab, unbezahlte Rechnungen, nicht gesendete Mails, Backup-Status, TSE-Status), Schnellaktionen (Neue Reservierung, Walk-in, Suche, Putzliste, Tagesabschluss).

**Zimmerplan:** Herzstück; links Zimmerliste, oben Tage mit Wochenende und Feiertagen markiert, Status-Legende, Zoom, Sprung zu Datum, Suche.

**Reservierungsmaske:** linke Spalte Gast/Firma, Mitte Zeitraum/Kategorie/Zimmer/Preis je Nacht, rechts Konto und Dokumente; alles ohne Seitenwechsel.

**Tastaturkürzel:** N neue Reservierung, / Suche, I Check-in, O Check-out, R Rechnung, T Tagesabschluss, Esc schließt Dialoge.

**Design:** ruhige Palette (Weiß, warmes Grau, eine dunkle Akzentfarbe aus dem Logo), Inter oder Systemschrift, 8-px-Raster, feste Spaltenbreiten, keine Verläufe, keine Emojis, keine Karten-Collagen, keine Marketing-Floskeln; Tabellen mit Zebra-Zeilen und rechtsbündigen Beträgen; Zustände über Text und dezente Farbe; Dark Mode optional.

**Druckvorlagen (A4):** Briefkopf mit Logo links und Firmendaten rechts; Adressfeld nach DIN 5008 (Fensterumschlag); Infoblock rechts (Rechnungsnummer, Datum, Leistungszeitraum, Kundennummer, Zimmer, Ihr Zeichen); Betreffzeile; Positionstabelle (Datum, Beschreibung, Menge, Einzelpreis, Steuersatz, Betrag) mit Zwischensummen je Aufenthalt bei Sammelrechnungen; Steuerübersicht je Satz (Netto, USt, Brutto); Zahlungshinweis (Zahlart/Zahlungsziel „sofort nach Erhalt“, bereits bezahlt); Grußzeile; Fußzeile mit Bank (IBAN/BIC), Steuernummer/USt-IdNr., Handelsregister, Geschäftsführung, Seitenzahl „Seite x von y“. Dasselbe Raster für Angebote, Bestätigungen und Mahnungen; Listen (A5/A4) mit Kopfzeile Datum/Hoteldatum/Erstellt von.

---

## 9. Nicht-funktionale Anforderungen

- Leistung: Seitenaufrufe unter 300 ms; Zimmerplan lädt nur den sichtbaren Zeitraum; Indizes auf Datum, Zimmer, Gastname, Rechnungsnummer; optimistische Oberfläche.
- Sicherheit: Argon2id, HttpOnly/SameSite-Cookies, CSRF-Schutz, Login-Ratenbegrenzung, serverseitige Rechteprüfung, Audit-Log nur anfügbar, Kartendaten verschlüsselt, Dienstkonto mit Minimalrechten, keine offenen Ports außer 3000 im LAN (Tablet) und localhost.
- Zuverlässigkeit: Transaktionen für alle schreibenden Vorgänge, idempotenter Tagesabschluss, Wiederholung bei TSE/Mail-Ausfall, tägliches Backup, Restore getestet.
- Tests: Unit-Tests für alle Fachregeln (Steuer, Rundung, Nummernkreis, Verfügbarkeit, Preisauflösung, Akkordlohn, Wechselgeld, Kennzahlen, ZUGFeRD-Validierung, Parser), Playwright-Klickstrecken je Meilenstein, Seed-Daten mit 40 Zimmern, Beispielgästen, Preislisten, Artikeln.
- Wartbarkeit: Module unabhängig, Ereignisse statt Direktaufrufe, Einstellungen in der DB, Verfahrensdokumentation wächst mit.

---

## 10. Anhang A – Entscheidungsgrundlage (FAQ-Antworten vom 29./30.11.2026)

| Nr. | Antwort |
| --- | --- |
| A1 | Jedes Zimmer in jeder Kategorie belegbar; Kategorie bei Reservierung wählen |
| A2 | Preise änderbar; Preislisten mit Gültigkeitszeiträumen (z. B. bestimmte Wochen); Firmenpreise |
| A3 | Frühstück immer extra, nie im Zimmerpreis; Frühstücksliste ja |
| A4 | Alle Zusatzleistungen; Artikel frei anlegbar (Preis, Steuersatz, Kategorie); Artikel „Diverses“; je Artikel ein Rechnungstext-Feld |
| A5 | Gruppen mit Kontingent, Rooming-Liste, Sammelrechnung |
| A6 | Zahlungsziel sofort nach Erhalt; Rechnung nach Abreise erstellen und senden; keine Monatsrechnung; Sammelrechnungen Pflicht |
| A7 | Alle Zahlarten; Nexi/Ingenico-Terminal läuft in Version 1 getrennt; Phase 2: Betrag per ZVT ans Terminal senden |
| A8 | Stornobedingungen je Preisliste, No-Show-Gebühr, Option 7 Tage |
| A9 | Tagesabschluss per Knopf ab 0 Uhr; Listen manuell drucken |
| A10 | Dokumente Deutsch und Englisch |
| B1–B2 | Ein Desktop-PC, kein Server; Tablet nur für Unterschriften |
| B3 | A4-Drucker, Listen A4/A5 |
| B4 | Kein Fernzugriff |
| B5 | Backup auf demselben PC; zweites Ziel empfohlen |
| B6 | TypeScript, Next.js, SQLite |
| B7 | Komplette Altdaten übernehmen; Testdatei folgt; Skript wandelt und gleicht ab |
| B9 | Name AscotPMS, lokal unter localhost:3000 |
| C1 | Barrechnung im PMS mit Wechselgeld-Funktion → TSE-Pflicht |
| C2 | Rechnungsnummernkreis aus VelCOM fortführen |
| C3 | Komplett neues professionelles Layout |
| C4 | Kein DATEV; Tagesabschluss als PDF mit Vorschau |
| C5 | ZUGFeRD sofort (Umsatz über 800.000 €) |
| C6 | Keine Kurtaxe |
| C7 | Tablet: AGB-Unterschrift für jeden Gast, Meldeschein ausfüllbar |
| C8 | Beherbergungsstatistik aus dem Programm, Meldung von Hand in IDEV |
| C9 | Keine automatischen Löschfristen; manuelles Löschen von Karteien und Kartendaten |
| D1 | Kein Channel-Manager; PDF-Import und Listenabgleich |
| D2 | Website-Anbindung Phase 2 |
| D3 | Kein Schließsystem |
| D4 | Keine Telefon-/TV-/WLAN-Gebühren |
| D5 | SMTP des Hotels (Zugangsdaten folgen) |
| D6 | Terminal-Anbindung per ZVT in Phase 2 (nur Betrag senden, Ergebnis zurück); kein Zahlungs-Gateway (30.11.) |
| E1–E2 | Akkordsätze aus bisherigem Tool (Tabelle folgt); Zuteilung automatisch nach Akkordwert, manuell korrigierbar |
| E3–E4 | Papier, kein Tablet; Kontrollliste nur drucken |
| E5 | Technik-Meldungen nicht in Version 1 |
| F2 | Keine Auto-Sperre; Abmelden beim Schichtwechsel |
| F3 | Rechte-Matrix wie Abschnitt 4 |
| F4 | Keine 2FA in Version 1 |
| G1–G5 | Hell, ruhig, Akzentfarbe aus Logo; kompakt; keine Referenz-Screens; nur Deutsch; Cockpit ja |
| H1–H5 | Meilensteine wie ROADMAP; autonom, nur Blockierendes fragen; Prompt Deutsch, Code Englisch; so schnell wie möglich; zweite Testperson ab M4 |
| Kartendaten | Manuell notierte Kartennummern an der Reservierung (nicht vom Terminal), verschlüsselt, ohne Prüfziffer |
