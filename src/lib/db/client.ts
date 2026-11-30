import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

export type Db = BetterSQLite3Database & { $client: Database.Database };
/** Datenbank oder laufende Transaktion; Services arbeiten immer mit einer Transaktion. */
export type Tx = BaseSQLiteDatabase<'sync', Database.RunResult>;

export function openDatabase(file: string): Db {
  const sqlite = new Database(file);
  configure(sqlite);
  return drizzle({ client: sqlite });
}

/** Für Tests: frische Datenbank im Speicher. */
export function openMemoryDatabase(): Db {
  const sqlite = new Database(':memory:');
  configure(sqlite);
  return drizzle({ client: sqlite });
}

function configure(sqlite: Database.Database): void {
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');
}
