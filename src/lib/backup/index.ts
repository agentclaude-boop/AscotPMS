import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { fileStamp } from '../time';

/**
 * Sicherung (SPEC 6.16, D-021): konsistente SQLite-Kopie per VACUUM INTO, Dokumentarchiv
 * synchronisieren, Einstellungen als JSON. Ein Ordner je Sicherung, Rotation nach Tagen.
 * config.json (Schlüssel für Kartendaten ab M3) wird bewusst nicht gesichert.
 *
 * Aufbau eines Ziels:
 *   <ziel>/2026-11-30_030000/ascotpms.db, settings.json, manifest.json
 *   <ziel>/archive/…   (Archivdateien werden nie überschrieben, deshalb einmal je Ziel)
 */

export const BACKUP_DB_FILE = 'ascotpms.db';
const SNAPSHOT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})_(\d{6})$/;

export interface BackupTarget {
  kind: 'primary' | 'secondary';
  dir: string;
}

export interface BackupResult {
  target: 'primary' | 'secondary';
  status: 'ok' | 'failed';
  filePath: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  error: string | null;
  removedSnapshots: string[];
}

export interface BackupOptions {
  sqlite: Database.Database;
  archiveDir: string;
  targets: BackupTarget[];
  retentionDays: number;
  now: Date;
  settingsExport: unknown;
  appVersion: string;
}

export function sha256File(file: string): string {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** Kopiert Dateien, die im Ziel noch fehlen (Archiv ist nur anfügend). */
export function syncArchive(source: string, target: string): number {
  if (!fs.existsSync(source)) return 0;
  let copied = 0;
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) {
      copied += syncArchive(from, to);
    } else if (entry.isFile() && !fs.existsSync(to)) {
      fs.mkdirSync(target, { recursive: true });
      fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
      copied++;
    }
  }
  return copied;
}

/** Löscht Sicherungsordner, die älter als retentionDays sind. Fremde Ordner bleiben unberührt. */
export function rotateSnapshots(dir: string, retentionDays: number, now: Date): string[] {
  if (!fs.existsSync(dir)) return [];
  const cutoff = fileStamp(new Date(now.getTime() - retentionDays * 86_400_000));
  const removed: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !SNAPSHOT_PATTERN.test(entry.name)) continue;
    if (entry.name < cutoff) {
      fs.rmSync(path.join(dir, entry.name), { recursive: true, force: true });
      removed.push(entry.name);
    }
  }
  return removed.sort();
}

/** Prüft, ob eine Sicherung eine lesbare, intakte SQLite-Datenbank ist. */
export function verifyBackupFile(file: string): boolean {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const row = db.prepare('PRAGMA quick_check').get() as { quick_check: string };
    return row.quick_check === 'ok';
  } finally {
    db.close();
  }
}

function uniqueSnapshotDir(targetDir: string, now: Date): string {
  let stamp = fileStamp(now);
  let dir = path.join(targetDir, stamp);
  // Zwei Sicherungen in derselben Sekunde: eine Sekunde weiterzählen statt überschreiben.
  let offset = 1;
  while (fs.existsSync(dir)) {
    stamp = fileStamp(new Date(now.getTime() + offset * 1000));
    dir = path.join(targetDir, stamp);
    offset++;
  }
  return dir;
}

function writeSnapshotExtras(dir: string, options: BackupOptions, dbFile: string, sha: string, size: number): void {
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(options.settingsExport, null, 2), 'utf8');
  fs.writeFileSync(
    path.join(dir, 'manifest.json'),
    JSON.stringify(
      { createdAt: options.now.toISOString(), appVersion: options.appVersion, database: path.basename(dbFile), sha256: sha, sizeBytes: size },
      null,
      2,
    ),
    'utf8',
  );
}

/**
 * Erstellt die Sicherung im ersten Ziel und kopiert sie in weitere Ziele. Ein Fehler im
 * zweiten Ziel lässt das erste gültig.
 */
export function createBackup(options: BackupOptions): BackupResult[] {
  const results: BackupResult[] = [];
  const [primary, ...others] = options.targets;
  if (!primary) return results;

  let snapshotDir: string | null = null;
  let dbFile: string | null = null;
  let sha: string | null = null;
  let size: number | null = null;

  try {
    fs.mkdirSync(primary.dir, { recursive: true });
    snapshotDir = uniqueSnapshotDir(primary.dir, options.now);
    fs.mkdirSync(snapshotDir);
    dbFile = path.join(snapshotDir, BACKUP_DB_FILE);
    // SQLite-spezifisch (D-032): konsistente Kopie auch bei laufendem Betrieb (WAL).
    options.sqlite.prepare('VACUUM INTO ?').run(dbFile);
    if (!verifyBackupFile(dbFile)) throw new Error('Integritätsprüfung der Sicherung fehlgeschlagen');
    sha = sha256File(dbFile);
    size = fs.statSync(dbFile).size;
    writeSnapshotExtras(snapshotDir, options, dbFile, sha, size);
    syncArchive(options.archiveDir, path.join(primary.dir, 'archive'));
    const removed = rotateSnapshots(primary.dir, options.retentionDays, options.now);
    results.push({ target: primary.kind, status: 'ok', filePath: dbFile, sizeBytes: size, sha256: sha, error: null, removedSnapshots: removed });
  } catch (error) {
    results.push({ target: primary.kind, status: 'failed', filePath: dbFile, sizeBytes: null, sha256: null, error: errorText(error), removedSnapshots: [] });
    return results;
  }

  for (const target of others) {
    let copy: string | null = null;
    try {
      fs.mkdirSync(target.dir, { recursive: true });
      const targetSnapshot = path.join(target.dir, path.basename(snapshotDir));
      fs.cpSync(snapshotDir, targetSnapshot, { recursive: true, errorOnExist: true, force: false });
      copy = path.join(targetSnapshot, BACKUP_DB_FILE);
      if (sha256File(copy) !== sha) throw new Error('Prüfsumme der Kopie weicht ab');
      syncArchive(options.archiveDir, path.join(target.dir, 'archive'));
      const removed = rotateSnapshots(target.dir, options.retentionDays, options.now);
      results.push({ target: target.kind, status: 'ok', filePath: copy, sizeBytes: size, sha256: sha, error: null, removedSnapshots: removed });
    } catch (error) {
      results.push({ target: target.kind, status: 'failed', filePath: copy, sizeBytes: null, sha256: null, error: errorText(error), removedSnapshots: [] });
    }
  }
  return results;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
