import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { changedKeys, recordAudit, redact, REDACTED } from '@/lib/audit';
import { auditLog } from '@/lib/audit/schema';
import { asSystem, createTestDb } from '@/test/helpers';

/** Fehlertext samt Ursache (Drizzle verpackt SQLite-Fehler). */
function failure(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    const e = error as Error & { cause?: Error };
    return `${e.message} ${e.cause?.message ?? ''}`;
  }
  return 'kein Fehler';
}

describe('Änderungsprotokoll', () => {
  it('ist nur anfügbar: UPDATE und DELETE schlagen fehl', () => {
    const db = createTestDb({ testUsers: false });
    asSystem(db, (ctx) => recordAudit(ctx, { entityType: 'x', entityId: '1', action: 'create', after: { a: 1 } }));
    expect(failure(() => db.update(auditLog).set({ action: 'changed' }).run())).toMatch(/append-only/);
    expect(failure(() => db.delete(auditLog).run())).toMatch(/append-only/);
    expect(failure(() => db.run(sql`DELETE FROM audit_log`))).toMatch(/append-only/);
    expect(failure(() => db.$client.exec('UPDATE audit_log SET action = 1'))).toMatch(/append-only/);
  });

  it('schwärzt Passwort-Hashes und Token auch verschachtelt', () => {
    expect(redact({ login: 'a', passwordHash: 'h', nested: { tokenHash: 't', ok: 1 }, list: [{ password: 'p' }] })).toEqual({
      login: 'a',
      passwordHash: REDACTED,
      nested: { tokenHash: REDACTED, ok: 1 },
      list: [{ password: REDACTED }],
    });
  });

  it('ermittelt geänderte Felder', () => {
    expect(changedKeys({ a: 1, b: 2, c: [1] }, { a: 1, b: 3, d: 4, c: [1] })).toEqual(['b', 'd']);
    expect(changedKeys(null, { a: 1 })).toEqual(['a']);
  });
});
