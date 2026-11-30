import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrate';
import { PermissionDeniedError } from '@/lib/errors';
import { systemActor } from '@/lib/service/context';
import { seedBase, seedTestUserAccounts } from '@/server/seed';
import { actorFor, run } from '@/test/helpers';
import { runBackup, updateBackupConfig } from './index';

let tmp: string;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ascot-runbackup-'));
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

describe('Sicherung als Vorgang', () => {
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
