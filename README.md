# AscotPMS

Hotelverwaltung für das Hotel Ascot Remscheid. Fachliche Grundlage: `CLAUDE.md`, `docs/SPEC.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`.

## Entwicklung

Voraussetzungen: Node.js 24 LTS (22 LTS geht auch, D-053), pnpm 10.

```bash
pnpm install
pnpm db:seed -- --test-users --demo
pnpm dev
```

Einmalig `pnpm exec next telemetry disable` (keine Nutzungsdaten an Vercel, D-055). Dann `http://localhost:3000` öffnen. Testbenutzer: `admin`, `manager`, `rezeption`, `hk`, `buchhaltung`, Passwort jeweils `ascot-test` (nur Entwicklung und Abnahme, D-049). Die Daten liegen in `./data` (anderer Ort: `ASCOT_DATA_DIR`).

| Befehl | Zweck |
| --- | --- |
| `pnpm check` | Lint, Typprüfung, Unit-Tests |
| `pnpm e2e` | Build und Playwright-Klickstrecken (eigener Datenordner `.e2e-data`) |
| `pnpm db:generate` | Migration aus geänderten `schema.ts` erzeugen |
| `pnpm db:migrate` | Migrationen anwenden (vorher Sicherung) |
| `pnpm db:seed` | Grunddaten anlegen; `-- --test-users` für Testbenutzer, `-- --demo` für Beispielpreise, Beispiel-Firma und Gäste |
| `pnpm backup:now` | Sicherung sofort |
| `pnpm build:service` | Einrichtung als Windows-Dienst (siehe `docs/abnahme/M1.md`, Teil A); `-- --dry-run` zeigt nur an |
| `pnpm service:update` | Update auf dem Rezeptions-PC (stoppt und startet den Dienst) |
| `pnpm service:shortcut` | Verknüpfung auf Desktop und im Startmenü neu anlegen |

## Aufbau

- `src/modules/<name>/` – je Modul `schema.ts`, `service.ts` (Fachlogik ohne Next.js), `permissions.ts`, `events.ts`, `index.ts`, `ui/`
- `src/lib/` – Datenbank, Rechte, Audit, Ereignisse, Zeit, i18n, Sicherung
- `src/server/` – Anbindung an Next.js (Sitzung, Aktionen, Start)
- `src/app/` – Seiten, möglichst dünn
- `drizzle/` – Migrationen, nie nachträglich ändern
- `scripts/` – Seed, Migration, Sicherung, Windows-Dienst
