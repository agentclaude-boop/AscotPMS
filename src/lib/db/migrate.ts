import fs from 'node:fs';
import path from 'node:path';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import type { Db } from './client';

export const MIGRATIONS_FOLDER = path.join(/*turbopackIgnore: true*/ process.cwd(), 'drizzle');
const MIGRATIONS_TABLE = '__drizzle_migrations';

interface Journal {
  entries: { idx: number; tag: string }[];
}

/** Anzahl der Migrationen, die noch nicht auf die Datenbank angewendet sind. */
export function pendingMigrationCount(db: Db, folder: string = MIGRATIONS_FOLDER): number {
  const journal = JSON.parse(
    fs.readFileSync(path.join(folder, 'meta', '_journal.json'), 'utf8'),
  ) as Journal;
  const exists = db.$client
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(MIGRATIONS_TABLE);
  if (!exists) return journal.entries.length;
  const row = db.$client.prepare(`SELECT COUNT(*) AS n FROM ${MIGRATIONS_TABLE}`).get() as {
    n: number;
  };
  return Math.max(0, journal.entries.length - row.n);
}

/** Hat die Datenbank schon Fachtabellen? (Dann wird vor Migrationen gesichert.) */
export function hasUserTables(db: Db): boolean {
  const row = db.$client
    .prepare(
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> ?",
    )
    .get(MIGRATIONS_TABLE) as { n: number };
  return row.n > 0;
}

export function runMigrations(db: Db, folder: string = MIGRATIONS_FOLDER): void {
  migrate(db, { migrationsFolder: folder, migrationsTable: MIGRATIONS_TABLE });
}
