// pnpm service:update – neuen Stand einspielen: Sicherung → Stand holen → Build → Migrationen → Dienst neu starten.
import { dataDir, loadService, parseFlags, requireSupportedNode, requireWindows, sh, step } from './lib.mjs';

const flags = parseFlags();
requireSupportedNode();
requireWindows(flags.dryRun);
const env = { ASCOT_DATA_DIR: dataDir() };

step('1/5 Sicherung vor dem Update');
sh('pnpm exec tsx scripts/backup-now.ts', { dryRun: flags.dryRun, env });
step('2/5 Neuen Stand holen');
sh('git pull --ff-only', { dryRun: flags.dryRun });
sh('pnpm install --frozen-lockfile', { dryRun: flags.dryRun });
step('3/5 Build');
sh('pnpm build', { dryRun: flags.dryRun, env });
step('4/5 Migrationen (mit Sicherung davor)');
sh('pnpm exec tsx scripts/migrate.ts', { dryRun: flags.dryRun, env });
step('5/5 Dienst neu starten');
if (flags.dryRun) step('Dienst "AscotPMS" stoppen und starten');
else {
  const svc = await loadService();
  await new Promise((resolve, reject) => {
    svc.once('stop', () => svc.start());
    svc.once('alreadystopped', () => svc.start());
    svc.once('start', resolve);
    svc.once('error', reject);
    svc.stop();
  });
}
console.log('Update abgeschlossen.');
