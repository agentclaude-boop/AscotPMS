import { dataPaths, ensureDataDirs } from '@/lib/config';
import { openDatabase, type Db } from '@/lib/db/client';
import { hasUserTables, pendingMigrationCount, runMigrations } from '@/lib/db/migrate';
import { logger } from '@/lib/logger';
import { systemActor } from '@/lib/service/context';
import { runBackup } from '@/modules/settings';
import { seedBase } from './seed';
import { APP_VERSION } from './version';

const globalForDb = globalThis as unknown as { ascotDb?: Db };

/**
 * Öffnet die Datenbank einmal je Prozess, wendet ausstehende Migrationen an (vorher Sicherung,
 * wenn schon Daten vorhanden sind) und legt fehlende Grunddaten an.
 */
export function getDb(): Db {
  if (globalForDb.ascotDb) return globalForDb.ascotDb;
  const paths = dataPaths();
  ensureDataDirs(paths);
  const db = openDatabase(paths.dbFile);
  prepareDatabase(db, paths.backups, paths.archive);
  globalForDb.ascotDb = db;
  return db;
}

export function prepareDatabase(db: Db, backupsDir: string, archiveDir: string): void {
  const pending = pendingMigrationCount(db);
  if (pending > 0) {
    if (hasUserTables(db)) {
      // Vor jeder Migration sichern (SPEC 6.16). Schlägt das fehl, wird nicht migriert.
      const runs = runBackup(db, {
        actor: systemActor('migration'),
        kind: 'pre_migration',
        primaryDir: backupsDir,
        archiveDir,
        appVersion: APP_VERSION,
      });
      if (runs[0]?.status !== 'ok') {
        throw new Error(`Sicherung vor der Migration fehlgeschlagen: ${runs[0]?.error ?? 'unbekannt'}`);
      }
    }
    logger.info(`Wende ${pending} Migration(en) an`);
    runMigrations(db);
  }
  seedBase(db);
}
