import fs from 'node:fs';
import { dataPaths } from '@/lib/config';
import { lastBackupRun, lastSuccessfulBackup, type BackupRunRow } from '@/modules/settings';
import { getDb } from './db';
import { APP_VERSION } from './version';

export const BACKUP_OVERDUE_MS = 26 * 3_600_000;

export interface HealthReport {
  ok: boolean;
  database: { ok: boolean; error: string | null };
  disk: { freeBytes: number; totalBytes: number } | null;
  lastBackup: BackupRunRow | null;
  lastBackupRun: BackupRunRow | null;
  backupOverdue: boolean;
  version: string;
  dataDir: string;
  checkedAt: string;
}

/** Zustand für /health und das Cockpit (SPEC 6.16). TSE und E-Mail folgen mit M5/M6. */
export function getHealth(now: Date = new Date()): HealthReport {
  const paths = dataPaths();
  let database = { ok: true, error: null as string | null };
  let lastBackup: BackupRunRow | null = null;
  let lastRun: BackupRunRow | null = null;
  try {
    const db = getDb();
    db.$client.prepare('SELECT 1').get();
    db.transaction((tx) => {
      lastBackup = lastSuccessfulBackup(tx) ?? null;
      lastRun = lastBackupRun(tx) ?? null;
    });
  } catch (error) {
    database = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  let disk: HealthReport['disk'] = null;
  try {
    const stats = fs.statfsSync(paths.root);
    disk = { freeBytes: stats.bavail * stats.bsize, totalBytes: stats.blocks * stats.bsize };
  } catch {
    disk = null;
  }
  const last = lastBackup as BackupRunRow | null;
  const backupOverdue = !last || now.getTime() - Date.parse(last.startedAt) > BACKUP_OVERDUE_MS;
  return {
    ok: database.ok,
    database,
    disk,
    lastBackup: last,
    lastBackupRun: lastRun,
    backupOverdue,
    version: APP_VERSION,
    dataDir: paths.root,
    checkedAt: now.toISOString(),
  };
}
