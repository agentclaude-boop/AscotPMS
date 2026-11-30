// pnpm service:uninstall – entfernt den Windows-Dienst. Der Datenordner bleibt stehen.
import { dataDir, loadService, parseFlags, requireWindows, step } from './lib.mjs';

const flags = parseFlags();
requireWindows(flags.dryRun);
if (flags.dryRun) {
  step('Dienst "AscotPMS" stoppen und entfernen');
} else {
  const svc = await loadService();
  await new Promise((resolve) => {
    svc.on('uninstall', resolve);
    svc.on('alreadyuninstalled', resolve);
    svc.uninstall();
  });
}
console.log(`Dienst entfernt. Daten bleiben erhalten in: ${dataDir()}`);
