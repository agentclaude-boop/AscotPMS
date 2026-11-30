import fs from 'node:fs';
import path from 'node:path';

/**
 * Datenordner (D-033): produktiv C:\ProgramData\AscotPMS (setzt der Windows-Dienst über
 * ASCOT_DATA_DIR), in der Entwicklung ./data. config.json wird nicht mitgesichert.
 */
export function dataDir(): string {
  return path.resolve(process.env.ASCOT_DATA_DIR ?? path.join(process.cwd(), 'data'));
}

export interface DataPaths {
  root: string;
  dbDir: string;
  dbFile: string;
  archive: string;
  backups: string;
  logs: string;
  configFile: string;
}

export function dataPaths(root: string = dataDir()): DataPaths {
  return {
    root,
    dbDir: path.join(root, 'db'),
    dbFile: path.join(root, 'db', 'ascotpms.db'),
    archive: path.join(root, 'archive'),
    backups: path.join(root, 'backups'),
    logs: path.join(root, 'logs'),
    configFile: path.join(root, 'config.json'),
  };
}

export function ensureDataDirs(paths: DataPaths = dataPaths()): void {
  for (const dir of [paths.root, paths.dbDir, paths.archive, paths.backups, paths.logs]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/** Technische Konfiguration, die vor der Datenbank gebraucht wird. Alles Fachliche steht in der DB. */
export interface AppConfig {
  host: string;
  port: number;
}

const DEFAULT_CONFIG: AppConfig = { host: '127.0.0.1', port: 3000 };

export function loadConfig(paths: DataPaths = dataPaths()): AppConfig {
  let fileConfig: Partial<AppConfig> = {};
  if (fs.existsSync(paths.configFile)) {
    fileConfig = JSON.parse(fs.readFileSync(paths.configFile, 'utf8')) as Partial<AppConfig>;
  }
  const config = { ...DEFAULT_CONFIG, ...fileConfig };
  if (process.env.ASCOT_PORT) config.port = Number(process.env.ASCOT_PORT);
  if (process.env.ASCOT_HOST) config.host = process.env.ASCOT_HOST;
  return config;
}

/** Legt config.json mit Standardwerten an, falls sie fehlt. Bestehende Werte bleiben unberührt. */
export function writeDefaultConfig(paths: DataPaths = dataPaths()): boolean {
  if (fs.existsSync(paths.configFile)) return false;
  fs.writeFileSync(paths.configFile, JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n', 'utf8');
  return true;
}
