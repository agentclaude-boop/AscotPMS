// pnpm service:update – neuen Stand einspielen. Als Administrator im Projektordner ausführen.
// Ablauf: Sicherung → Dienst stoppen → Stand holen → Abhängigkeiten → Build → Migrationen → Dienst starten.
// Der Dienst wird vorher gestoppt, weil Windows geladene Dateien (SQLite-Modul, .next) sperrt.
import { dataDir, loadService, parseFlags, requireSupportedNode, requireWindows, sh, step } from './lib.mjs';

const flags = parseFlags();
requireSupportedNode();
requireWindows(flags.dryRun);
const env = { ASCOT_DATA_DIR: dataDir() };

function waitFor(svc, action, doneEvents) {
  return new Promise((resolve, reject) => {
    for (const event of doneEvents) svc.once(event, resolve);
    svc.once('error', reject);
    svc[action]();
  });
}

step('1/6 Sicherung vor dem Update');
sh('pnpm exec tsx scripts/backup-now.ts', { dryRun: flags.dryRun, env });

step('2/6 Dienst stoppen');
let svc = null;
if (flags.dryRun) step('Dienst "AscotPMS" stoppen');
else {
  svc = await loadService();
  await waitFor(svc, 'stop', ['stop', 'alreadystopped']);
}

try {
  step('3/6 Neuen Stand holen');
  sh('git pull --ff-only', { dryRun: flags.dryRun });
  step('4/6 Abhängigkeiten');
  sh('pnpm install --frozen-lockfile', { dryRun: flags.dryRun });
  step('5/6 Build und Migrationen (mit Sicherung davor)');
  sh('pnpm build', { dryRun: flags.dryRun, env });
  sh('pnpm exec tsx scripts/migrate.ts', { dryRun: flags.dryRun, env });
} finally {
  // Auch wenn ein Schritt scheitert: Dienst wieder starten (mit dem bisherigen Build, falls der neue fehlt).
  step('6/6 Dienst starten');
  if (flags.dryRun) step('Dienst "AscotPMS" starten');
  else if (svc) await waitFor(svc, 'start', ['start']);
}
console.log('Update abgeschlossen.');
