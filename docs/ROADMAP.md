# AscotPMS – Meilensteine

Stand: 30.11.2026. Reihenfolge ist auf den schnellsten Weg zum Einsatz ausgelegt: nach M5 plus Altdaten-Import kann das Hotel im Parallelbetrieb neben VelCOM arbeiten; M6–M8 laufen währenddessen weiter. Jeder Meilenstein: Plan-Modus → „go“ → Bau → `pnpm check` und E2E grün → `docs/abnahme/M<N>.md` → Test durch Mike → Befunde beheben → Git-Tag `m<N>`.

| M | Inhalt | Abnahme (Mike klickt) |
| --- | --- | --- |
| **M1 Grundgerüst** | Repo, Projektstruktur nach CLAUDE.md, Windows-Dienst und App-Modus-Verknüpfung, SQLite mit Migrationen, Anmeldung/Rollen/Rechte, Audit-Log, Einstellungen mit Firmendaten (Platzhalter), Layout mit Cockpit-Hülle, i18n, Seed mit 40 Zimmern und Kategorien, `/health`, Backup-Job; Altdaten-Analyse starten, sobald die Testdatei in `docs/samples/` liegt (Reader, Felddokumentation) | Anmeldung mit drei Rollen, Rechte greifen, Audit zeigt eine Änderung mit Vorher/Nachher, Dienst startet mit dem PC, Backup-Ordner enthält eine Sicherung |
| **M2 Stammdaten, Preislisten, Zimmerplan** | Zimmer und Sperren, Artikel mit Rechnungstext und Steueraufteilung, Preislisten mit Perioden/Wochentagen/Priorität, Firmenpreislisten; Zimmerplan mit Drag & Drop und Zoom; Reservierung mit Kategorie- und Preislistenwahl, Preis je Nacht, Status-Übergänge, Optionen, Storno mit Bedingungen, No-Show; Kategoriespiegel; Buchungsjournal | 10 Reservierungen in 5 Minuten, Preis kommt aus der richtigen Preisliste (Messewoche schlägt Standard), Doppelbelegung unmöglich, Verschieben per Maus mit Audit |
| **M3 Gäste, Firmen, Gruppen** | Profile mit Dubletten, Zusammenführen, Historie, Umsatz, Sperrvermerk; Firmen mit USt-IdNr. und Preisliste; Kartendaten verschlüsselt mit Maskierung, Vollanzeige, Löschbutton; Gruppen mit Kontingent, Rooming-Liste (CSV-Import), Master-Konto; Löschen/Anonymisieren; DSGVO-Export | Gruppe mit 12 Zimmern anlegen und Rooming-Liste importieren, Firmenpreis greift automatisch, Kartendaten maskiert und Vollanzeige im Audit sichtbar |
| **M4 Front Office** | Anreise-/Abreise-/Inhouse-/Frühstücks-/Zimmerstatusliste mit Druckvorschau; Check-in mit Zimmerzuweisung, Walk-in, Zimmerwechsel, verlängern/verkürzen, No-Show, Check-out; Unterschriften-Tablet `/sign` (AGB für alle, Meldeschein bei nicht-deutscher Staatsangehörigkeit, PDF am Aufenthalt); Tagesabschluss-Knopf mit Prüfungen, Logis-/Frühstücksbuchung, Bericht-PDF, Hoteldatum; Meldeschein-Löschjob | Kompletter Tag mit 5 Anreisen, 3 Abreisen, einer Unterschrift am Tablet; Tagesabschluss bucht Logis genau einmal und erzeugt das PDF in der heutigen Excel-Struktur |
| **M5 Kasse & Rechnung** | Konten und Split, Buchen/Rabatt/Storno-Zeile, Zahlungen; Rechnungslayout (neu, professionell, DIN 5008); Nummernkreis-Fortführung aus VelCOM; Entwurf/Festschreibung mit Pflichtangaben-Prüfung; ZUGFeRD-Erzeugung, Validierung und Einbettung für Firmenrechnungen; Storno/Gutschrift mit Neuausstellung; Sammelrechnung; Proforma; Debitoren und Mahnstufen; Rechnungsarchiv und -journal; Barkasse mit Kassensitzung, Wechselgeldrechner, Zählprotokoll, Kassenbuch; TSE-Adapter (Fake + fiskaly) mit Belegangaben und Ausfallprotokoll; DSFinV-K-Meldung im Tagesabschluss und Export | Rechnung Cent-genau mit 7/19-Aufteilung, ZUGFeRD-XML validiert (Prüfung mit externem Validator), Storno erzeugt Gutschrift und neue Rechnung, Sammelrechnung über 3 Zimmer, Barvorgang trägt TSE-Signatur (Fake im Test, fiskaly im Probebetrieb), Kassenbericht stimmt mit Zählprotokoll |
| **M6 Dokumente, Angebote, E-Mail** | Vorlagen-Editor mit Versionen und Vorschau; Standardvorlagen DE/EN für alle Dokumentarten; Textbausteine; Angebote mit Ablauf, Versand, Annahme → Reservierung; SMTP-Einstellungen, Ausgangs-Warteschlange, Sendeprotokoll, Massenaktion Bestätigungen | Angebot in 2 Minuten erstellt, versendet (kommt im Postfach an) und per Klick zur Reservierung; Bestätigung DE und EN korrekt; fehlgeschlagene Mail sichtbar und wiederholbar |
| **M7 Housekeeping & Akkordlohn** | Zimmerstatus-Ableitung, Reinigungsarten und Intervalle, Zimmermädchen-Stammdaten, Putzliste mit Zuteilung (manuell/automatisch), Druck je Zimmermädchen (A5/A4) und Übersicht, Kontrollliste, Listenarchiv mit Versionen, Akkordsätze, Monatsabrechnung PDF/Excel, Korrekturliste | Putzliste des Tages in 2 Klicks mit gleich verteiltem Akkordwert; Monatsabrechnung stimmt mit einer Handrechnung über drei Tage überein |
| **M8 Berichte, Import, Go-live** | Alle Berichte aus SPEC 6.11 mit PDF/Excel; Beherbergungsstatistik; Manager-Report; OTA-PDF-Import (Booking.com, HRS) mit Prüfbildschirm; Listenabgleich; Altdaten-Migration mit Probelauf, Echtlauf und Abgleichbericht; Backup-Wiederherstellung über die Oberfläche; Betriebshandbuch `docs/BETRIEB.md`; Verfahrensdokumentation vollständig | Booking.com-PDF wird zur Reservierung mit Kartendaten, Abgleich findet eine absichtlich fehlende Buchung, Altdaten vollständig (Summen alt = neu), Backup zurückgespielt, Beherbergungsstatistik für einen Monat passt zur Handzählung |
| **Phase 2** | Terminal-Anbindung per ZVT (Betrag senden, Ergebnis zurück; kein Zahlungs-Gateway, D-027), Website-Anbindung über Relay, Online-Angebotsannahme, Tagungen/Veranstaltungen, Technik-Meldungen, 2FA, DATEV-Export falls gewünscht | je Modul eigene Abnahme |

## Abnahme-Datei je Meilenstein

`docs/abnahme/M<N>.md` enthält: Voraussetzungen (Seed, Testbenutzer), nummerierte Klickliste mit erwartetem Ergebnis je Schritt, Testdaten (Namen, Zeiträume, Beträge), bekannte Einschränkungen, Fragen an Mike.

## Startnachricht (erste Sitzung)

```
Lies CLAUDE.md, docs/SPEC.md, docs/ROADMAP.md, docs/DECISIONS.md und docs/OPEN-QUESTIONS.md vollständig.
Fasse in 15 Zeilen zusammen, was du bauen wirst und welche Regeln unverhandelbar sind, damit ich sehe, dass du es richtig verstanden hast.
Plane dann Meilenstein M1 im Plan-Modus nach docs/plans/M1.md: Ordnerstruktur, Tabellen für M1 mit Spalten, Rechte als Code-Struktur, Liste der Seiten, Reihenfolge der Arbeitsschritte, geplante Tests, Installationsweg als Windows-Dienst.
Stelle mir nur Fragen, ohne die du nicht starten kannst: höchstens drei, jede mit deiner Empfehlung. Alles andere entscheidest du nach SPEC und trägst es in docs/DECISIONS.md ein.
Warte auf mein „go“, bevor du Code schreibst.
```

## Vorlage je weiterem Meilenstein

```
Neue Sitzung. Lies CLAUDE.md, docs/SPEC.md, docs/ROADMAP.md, docs/DECISIONS.md, docs/OPEN-QUESTIONS.md und docs/abnahme/M<N-1>.md (die Befunde daraus sind erledigt).
Plane Meilenstein M<N> im Plan-Modus nach docs/plans/M<N>.md. Höchstens drei blockierende Fragen mit Empfehlung. Warte auf „go“.
Nach „go“: baue M<N> vollständig nach Definition of Done, lass pnpm check und die E2E-Tests laufen, committe je Funktion, erzeuge docs/abnahme/M<N>.md mit Klickliste und Testdaten, ergänze CHANGELOG.md und docs/VERFAHRENSDOKU.md, setze Tag m<N>.
Melde dich erst wieder, wenn alles grün ist oder du blockiert bist.
```

## Befunde zurückgeben

```
Befunde aus meinem Test von M<N>:
1. …
2. …
Behebe sie in dieser Reihenfolge, schreibe je Befund einen Test, der ihn reproduziert, und nenne mir pro Punkt in einem Satz die Ursache.
```
