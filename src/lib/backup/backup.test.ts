import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrate';
import { systemActor } from '@/lib/service/context';
import { PermissionDeniedError } from '@/lib/errors';
import { runBackup, updateBackupConfig } from '@/modules/settings';
import { seedBase, seedTestUserAccounts } from '@/server/seed';
import { actorFor, run } from '@/test/helpers';
import { createBackup, rotateSnapshots, sha256File, syncArchive } from './index';

let tmp: string;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ascot-backup-'));
});
afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

function fileDb() {
  const db = openDatabase(path.join(tmp, 'live.db'));
  runMigrations(db);
  seedBase(db);
  seedTestUserAccounts(db);
  return db;
}

describe('Sicherung', () => {
  it('erzeugt eine lesbare Kopie mit denselben Zeilen, Prüfsumme und Manifest', () => {
    const db = fileDb();
    const archive = path.join(tmp, 'archive');
    fs.mkdirSync(path.join(archive, '2026'), { recursive: true });
    fs.writeFileSync(path.join(archive, '2026', 'rechnung.pdf'), 'PDF');
    const [result] = createBackup({
      sqlite: db.$client,
      archiveDir: archive,
      targets: [{ kind: 'primary', dir: path.join(tmp, 'backups') }],
      retentionDays: 30,
      now: new Date('2026-11-30T02:00:00Z'),
      settingsExport: { a: 1 },
      appVersion: 'test',
    });
    expect(result?.status).toBe('ok');
    expect(result?.filePath).toBe(path.join(tmp, 'backups', '2026-11-30_030000', 'ascotpms.db'));
    expect(sha256File(result!.filePath!)).toBe(result?.sha256);
    const copy = new Database(result!.filePath!, { readonly: true });
    for (const table of ['rooms', 'users', 'roles', 'audit_log', 'settings']) {
      const count = (d: Database.Database) => (d.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
      expect(count(copy)).toBe(count(db.$client));
    }
    copy.close();
    expect(JSON.parse(fs.readFileSync(path.join(tmp, 'backups', '2026-11-30_030000', 'settings.json'), 'utf8'))).toEqual({ a: 1 });
    expect(JSON.parse(fs.readFileSync(path.join(tmp, 'backups', '2026-11-30_030000', 'manifest.json'), 'utf8'))).toMatchObject({ sha256: result?.sha256 });
    expect(fs.readFileSync(path.join(tmp, 'backups', 'archive', '2026', 'rechnung.pdf'), 'utf8')).toBe('PDF');
  });

  it('zweite Sicherung in derselben Sekunde überschreibt nichts', () => {
    const db = fileDb();
    const options = { sqlite: db.$client, archiveDir: path.join(tmp, 'none'), targets: [{ kind: 'primary' as const, dir: path.join(tmp, 'b') }], retentionDays: 30, now: new Date('2026-11-30T02:00:00Z'), settingsExport: {}, appVersion: 't' };
    const a = createBackup(options)[0]!;
    const b = createBackup(options)[0]!;
    expect(a.filePath).not.toBe(b.filePath);
    expect(fs.existsSync(a.filePath!)).toBe(true);
  });

  it('Rotation löscht nur Sicherungsordner älter als die Aufbewahrung', () => {
    const dir = path.join(tmp, 'rot');
    for (const name of ['2026-10-30_030000', '2026-10-31_030000', '2026-11-29_030000', 'archive', 'eigener-ordner']) fs.mkdirSync(path.join(dir, name), { recursive: true });
    const removed = rotateSnapshots(dir, 30, new Date('2026-11-30T02:00:00Z'));
    expect(removed).toEqual(['2026-10-30_030000']);
    expect(fs.readdirSync(dir).sort()).toEqual(['2026-10-31_030000', '2026-11-29_030000', 'archive', 'eigener-ordner']);
  });

  it('Archiv-Synchronisierung kopiert nur Fehlendes und überschreibt nie', () => {
    const src = path.join(tmp, 'src');
    const dst = path.join(tmp, 'dst');
    fs.mkdirSync(src);
    fs.mkdirSync(dst);
    fs.writeFileSync(path.join(src, 'a.pdf'), 'neu');
    fs.writeFileSync(path.join(dst, 'a.pdf'), 'alt');
    fs.writeFileSync(path.join(src, 'b.pdf'), 'b');
    expect(syncArchive(src, dst)).toBe(1);
    expect(fs.readFileSync(path.join(dst, 'a.pdf'), 'utf8')).toBe('alt');
  });

  it('schreibt ins zweite Ziel; ein Fehler dort lässt das erste gültig', () => {
    const db = fileDb();
    const blocked = path.join(tmp, 'blockiert');
    fs.writeFileSync(blocked, 'Datei statt Ordner');
    const results = createBackup({
      sqlite: db.$client,
      archiveDir: path.join(tmp, 'none'),
      targets: [
        { kind: 'primary', dir: path.join(tmp, 'p') },
        { kind: 'secondary', dir: blocked },
      ],
      retentionDays: 30,
      now: new Date(),
      settingsExport: {},
      appVersion: 't',
    });
    expect(results.map((r) => [r.target, r.status])).toEqual([
      ['primary', 'ok'],
      ['secondary', 'failed'],
    ]);
    const ok = createBackup({
      sqlite: db.$client,
      archiveDir: path.join(tmp, 'none'),
      targets: [
        { kind: 'primary', dir: path.join(tmp, 'p') },
        { kind: 'secondary', dir: path.join(tmp, 'usb') },
      ],
      retentionDays: 30,
      now: new Date(Date.now() + 5000),
      settingsExport: {},
      appVersion: 't',
    });
    expect(ok.map((r) => r.status)).toEqual(['ok', 'ok']);
    expect(ok[1]?.sha256).toBe(ok[0]?.sha256);
  });

  it('runBackup protokolliert Läufe mit Audit; Fehler werden als failed gespeichert', () => {
    const db = fileDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => updateBackupConfig(ctx, { time: '03:00', retentionDays: 30, secondaryPath: path.join(tmp, 'usb') }));
    const rows = runBackup(db, { actor: admin, kind: 'manual', primaryDir: path.join(tmp, 'backups'), archiveDir: path.join(tmp, 'archive'), appVersion: 't' });
    expect(rows.map((r) => [r.target, r.status, r.createdBy])).toEqual([
      ['primary', 'ok', admin.userId],
      ['secondary', 'ok', admin.userId],
    ]);
    const blocked = path.join(tmp, 'kein-ordner');
    fs.writeFileSync(blocked, 'x');
    const failed = runBackup(db, { actor: systemActor('backup-job'), kind: 'schedule', primaryDir: blocked, archiveDir: tmp, appVersion: 't' });
    expect(failed[0]?.status).toBe('failed');
    expect(failed[0]?.error).toBeTruthy();
    const audit = db.$client.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE entity_type = 'backup'").get() as { n: number };
    expect(audit.n).toBe(3);
  });

  it('„Jetzt sichern“ nur mit settings.write', () => {
    const db = fileDb();
    expect(() => runBackup(db, { actor: actorFor(db, 'rezeption'), kind: 'manual', primaryDir: path.join(tmp, 'b'), archiveDir: tmp, appVersion: 't' })).toThrow(PermissionDeniedError);
  });
});
