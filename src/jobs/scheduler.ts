import cron, { type ScheduledTask } from 'node-cron';
import { dataPaths } from '@/lib/config';
import type { Db } from '@/lib/db/client';
import { logger } from '@/lib/logger';
import { systemActor } from '@/lib/service/context';
import { localTime } from '@/lib/time';
import { isScheduledBackupDue, runBackup } from '@/modules/settings';
import { APP_VERSION } from '@/server/version';

/**
 * Zeitgesteuerte Jobs im selben Prozess wie die Anwendung (D-035).
 * Prüft jede Minute, ob die tägliche Sicherung fällig ist; so greifen geänderte Uhrzeiten
 * sofort, und eine verpasste Sicherung (PC war aus) wird nachgeholt.
 */
const globalForJobs = globalThis as unknown as { ascotJobs?: ScheduledTask[] };

export function checkBackupDue(db: Db, now: Date = new Date()): void {
  const due = db.transaction((tx) => isScheduledBackupDue(tx, now, localTime(now)));
  if (!due) return;
  const paths = dataPaths();
  const runs = runBackup(db, {
    actor: systemActor('backup-job'),
    kind: 'schedule',
    primaryDir: paths.backups,
    archiveDir: paths.archive,
    appVersion: APP_VERSION,
  });
  for (const run of runs) {
    if (run.status === 'ok') logger.info(`Sicherung ${run.target} erstellt`, { file: run.filePath });
    else logger.error(`Sicherung ${run.target} fehlgeschlagen`, { error: run.error });
  }
}

export function startScheduler(db: Db): void {
  if (globalForJobs.ascotJobs) return;
  let running = false;
  const task = cron.schedule('* * * * *', () => {
    if (running) return;
    running = true;
    try {
      checkBackupDue(db);
    } catch (error) {
      logger.error('Sicherungs-Job fehlgeschlagen', error);
    } finally {
      running = false;
    }
  });
  globalForJobs.ascotJobs = [task];
  logger.info('Zeitplaner gestartet');
}
