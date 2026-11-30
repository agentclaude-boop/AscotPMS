// pnpm backup:now – erstellt sofort eine Sicherung in allen Zielen.
import { dataPaths } from '@/lib/config';
import { systemActor } from '@/lib/service/context';
import { runBackup } from '@/modules/settings';
import { getDb } from '@/server/db';
import { APP_VERSION } from '@/server/version';

const paths = dataPaths();
const db = getDb();
const runs = runBackup(db, { actor: systemActor('cli'), kind: 'manual', primaryDir: paths.backups, archiveDir: paths.archive, appVersion: APP_VERSION });
let failed = false;
for (const run of runs) {
  if (run.status === 'ok') console.log(`Sicherung ${run.target}: ${run.filePath} (SHA-256 ${run.sha256})`);
  else {
    failed = true;
    console.error(`Sicherung ${run.target} fehlgeschlagen: ${run.error}`);
  }
}
db.$client.close();
process.exit(failed ? 1 : 0);
