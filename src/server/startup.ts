import { dataPaths } from '@/lib/config';
import { configureLogger, logger } from '@/lib/logger';
import { startScheduler } from '@/jobs/scheduler';
import { getDb } from './db';
import { APP_VERSION } from './version';

export function startup(): void {
  const paths = dataPaths();
  configureLogger(paths.logs);
  logger.info(`AscotPMS ${APP_VERSION} startet`, { dataDir: paths.root });
  const db = getDb();
  if (process.env.ASCOT_DISABLE_JOBS !== '1') startScheduler(db);
}
