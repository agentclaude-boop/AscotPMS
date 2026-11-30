import fs from 'node:fs';
import path from 'node:path';

/**
 * Datenordner (D-033): produktiv C:\ProgramData\AscotPMS (setzt der Windows-Dienst über
 * ASCOT_DATA_DIR), in der Entwicklung ./data. config.json wird nicht mitgesichert.
 */
export function dataDir(): string {
  // Laufzeitpfad, nicht Teil des Builds (D-033).
  return path.resolve(/*turbopackIgnore: true*/ process.env.ASCOT_DATA_DIR ?? path.join(process.cwd(), 'data'));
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

// Port und Adresse stehen in config.json und werden von scripts/service/lib.mjs gelesen.
