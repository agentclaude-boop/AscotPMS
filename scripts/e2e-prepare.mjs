// Bereitet den Datenordner für die E2E-Tests vor: löschen, Migrationen, Grunddaten, Testbenutzer.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.env.ASCOT_DATA_DIR ?? '.e2e-data');
if (!dir.endsWith('.e2e-data')) throw new Error(`Unerwarteter E2E-Datenordner: ${dir}`);
fs.rmSync(dir, { recursive: true, force: true });
execSync('pnpm exec tsx scripts/seed.ts --test-users --demo', { stdio: 'inherit', env: { ...process.env, ASCOT_DATA_DIR: dir } });
