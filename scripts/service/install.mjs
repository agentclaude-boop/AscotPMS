// pnpm build:service – richtet AscotPMS auf dem Rezeptions-PC als Windows-Dienst ein.
// Als Administrator ausführen. Zum Prüfen ohne Änderungen: pnpm build:service -- --dry-run
import { dataDir, ensureDataDir, loadService, parseFlags, readConfig, requireSupportedNode, requireWindows, runPowerShell, sh, shortcutScript, step } from './lib.mjs';

const flags = parseFlags();
requireSupportedNode();
requireWindows(flags.dryRun);
const dir = dataDir();
const env = { ASCOT_DATA_DIR: dir };

console.log(`AscotPMS einrichten${flags.dryRun ? ' (Trockenlauf, es wird nichts geändert)' : ''}`);
console.log(`Datenordner: ${dir}\n`);

step('1/5 Datenordner und config.json');
ensureDataDir(dir, { dryRun: flags.dryRun });

if (!flags.skipBuild) {
  step('2/5 Produktions-Build');
  sh('pnpm build', { dryRun: flags.dryRun, env });
} else step('2/5 Build übersprungen (--skip-build)');

step('3/5 Datenbank: Migrationen, Grunddaten, Erst-Admin');
sh('pnpm exec tsx scripts/seed.ts --initial-admin', { dryRun: flags.dryRun, env });

step('4/5 Windows-Dienst registrieren (Autostart, Neustart nach Absturz)');
if (flags.dryRun) {
  step(`Dienst "AscotPMS" mit Skript scripts/service/run.mjs, ASCOT_DATA_DIR=${dir}, Starttyp automatisch`);
} else {
  const svc = await loadService();
  await new Promise((resolve, reject) => {
    svc.on('install', () => {
      step('Dienst installiert, wird gestartet …');
      svc.start();
    });
    svc.on('alreadyinstalled', () => {
      step('Dienst ist bereits installiert; für einen neuen Stand: pnpm service:update');
      resolve();
    });
    svc.on('start', () => {
      step('Dienst läuft.');
      resolve();
    });
    svc.on('invalidinstallation', () => {
      reject(new Error('Unvollständige Dienst-Installation gefunden. Bitte erst `pnpm service:uninstall` ausführen, dann erneut `pnpm build:service`.'));
    });
    svc.on('error', reject);
    svc.install();
  });
}

const config = readConfig(dir);
const url = `http://localhost:${config.port}`;
if (!flags.noShortcut) {
  step('5/5 Verknüpfungen auf dem Desktop und im Startmenü (Browser im App-Modus)');
  runPowerShell(shortcutScript(url), { dryRun: flags.dryRun });
} else step('5/5 Verknüpfung übersprungen (--no-shortcut)');

console.log(`\nFertig. AscotPMS: ${url}`);
console.log('Das Startpasswort für „admin“ steht oben (nur bei der ersten Einrichtung). Es muss bei der ersten Anmeldung geändert werden.');
