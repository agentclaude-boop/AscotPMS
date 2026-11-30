// pnpm service:shortcut – legt die Verknüpfungen (Desktop und Startmenü) neu an. Als Administrator ausführen.
import { dataDir, parseFlags, readConfig, requireWindows, runPowerShell, shortcutScript } from './lib.mjs';

const flags = parseFlags();
requireWindows(flags.dryRun);
const config = readConfig(dataDir());
runPowerShell(shortcutScript(`http://localhost:${config.port}`), { dryRun: flags.dryRun });
