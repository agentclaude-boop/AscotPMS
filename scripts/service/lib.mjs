// Gemeinsame Helfer für Start, Installation und Update des Windows-Dienstes.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SERVICE_NAME = 'AscotPMS';
export const SERVICE_DESCRIPTION = 'AscotPMS – Hotelverwaltung Hotel Ascot Remscheid (http://localhost:3000)';
export const DEFAULT_CONFIG = { host: '127.0.0.1', port: 3000 };

/** Datenordner (D-033): ASCOT_DATA_DIR, sonst unter Windows C:\ProgramData\AscotPMS, sonst ./data. */
export function dataDir() {
  if (process.env.ASCOT_DATA_DIR) return path.resolve(process.env.ASCOT_DATA_DIR);
  if (process.platform === 'win32') return path.join(process.env.ProgramData ?? 'C:\\ProgramData', 'AscotPMS');
  return path.join(ROOT, 'data');
}

export function configFile(dir = dataDir()) {
  return path.join(dir, 'config.json');
}

export function readConfig(dir = dataDir()) {
  const file = configFile(dir);
  const fromFile = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const config = { ...DEFAULT_CONFIG, ...fromFile };
  if (process.env.ASCOT_PORT) config.port = Number(process.env.ASCOT_PORT);
  if (process.env.ASCOT_HOST) config.host = process.env.ASCOT_HOST;
  return config;
}

/** Legt den Datenordner und config.json an, falls sie fehlen. Bestehendes bleibt unberührt. */
export function ensureDataDir(dir, { dryRun = false } = {}) {
  const dirs = ['', 'db', 'archive', 'backups', 'logs'].map((d) => path.join(dir, d));
  for (const d of dirs) {
    if (dryRun) step(`Ordner anlegen (falls fehlt): ${d}`);
    else fs.mkdirSync(d, { recursive: true });
  }
  const file = configFile(dir);
  if (fs.existsSync(file)) return;
  if (dryRun) step(`config.json anlegen: ${file}`);
  else fs.writeFileSync(file, JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n', 'utf8');
}

export function step(message) {
  console.log(`→ ${message}`);
}

/** Führt einen Befehl im Projektordner aus; im Trockenlauf wird er nur angezeigt. */
export function sh(command, { dryRun = false, env = {} } = {}) {
  step(command);
  if (dryRun) return;
  // Keine Telemetrie von Next.js vom Hotel-PC (D-055).
  execSync(command, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', ...env } });
}

export function parseFlags(argv = process.argv.slice(2)) {
  return { dryRun: argv.includes('--dry-run'), skipBuild: argv.includes('--skip-build'), noShortcut: argv.includes('--no-shortcut') };
}

export function requireWindows(dryRun) {
  if (process.platform === 'win32' || dryRun) return;
  console.error('Der Windows-Dienst kann nur unter Windows eingerichtet werden. Zum Prüfen: --dry-run');
  process.exit(1);
}

/** Unterstützt: Node.js 24 LTS (empfohlen) und 22 LTS (D-053). */
export const SUPPORTED_NODE_MAJORS = [24, 22];

export function requireSupportedNode() {
  const major = Number(process.versions.node.split('.')[0]);
  if (!SUPPORTED_NODE_MAJORS.includes(major)) {
    console.error(`Node.js 24 LTS (oder 22 LTS) wird benötigt, gefunden: ${process.versions.node}`);
    process.exit(1);
  }
}

export async function loadService() {
  const { Service } = (await import('node-windows')).default;
  const dir = dataDir();
  return new Service({
    name: SERVICE_NAME,
    description: SERVICE_DESCRIPTION,
    script: path.join(ROOT, 'scripts', 'service', 'run.mjs'),
    workingDirectory: ROOT,
    execPath: process.execPath,
    logpath: path.join(dir, 'logs'),
    // Neustart nach Absturz: erst nach 2 s, dann langsam länger, höchstens 10-mal am Stück.
    wait: 2,
    grow: 0.5,
    maxRestarts: 10,
    env: [
      { name: 'ASCOT_DATA_DIR', value: dir },
      { name: 'NODE_ENV', value: 'production' },
    ],
  });
}

/**
 * Verknüpfungen auf dem öffentlichen Desktop und im Startmenü (für alle Benutzer):
 * Edge im App-Modus, Chrome als Ausweichweg.
 */
export function shortcutScript(url) {
  return [
    "$ErrorActionPreference = 'Stop'",
    '$candidates = @(',
    '  "${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe",',
    '  "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe",',
    '  "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",',
    '  "${env:ProgramFiles(x86)}\\Google\\Chrome\\Application\\chrome.exe"',
    ')',
    '$browser = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1',
    "if (-not $browser) { throw 'Weder Edge noch Chrome gefunden.' }",
    '$shell = New-Object -ComObject WScript.Shell',
    '$folders = @([Environment]::GetFolderPath("CommonDesktopDirectory"), [Environment]::GetFolderPath("CommonPrograms"))',
    'foreach ($folder in $folders) {',
    '  $link = Join-Path $folder "AscotPMS.lnk"',
    '  $s = $shell.CreateShortcut($link)',
    '  $s.TargetPath = $browser',
    `  $s.Arguments = "--app=${url}"`,
    '  $s.IconLocation = "$browser,0"',
    '  $s.Description = "AscotPMS"',
    '  $s.Save()',
    '  Write-Output "Verknüpfung angelegt: $link"',
    '}',
  ].join('\n');
}

export function runPowerShell(script, { dryRun = false } = {}) {
  if (dryRun) {
    step('PowerShell-Skript:');
    console.log(script.replace(/^/gm, '    '));
    return;
  }
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`, { stdio: 'inherit' });
}
