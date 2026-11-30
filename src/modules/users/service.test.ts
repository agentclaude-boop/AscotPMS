import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { auditLog } from '@/lib/audit/schema';
import { DomainError, PermissionDeniedError, ValidationError } from '@/lib/errors';
import { systemActor } from '@/lib/service/context';
import { actorFor, asSystem, createTestDb, loginAs, run, TestClock } from '@/test/helpers';
import {
  authenticate,
  changeOwnPassword,
  createUser,
  listAuditEntries,
  listRoles,
  listUsers,
  logout,
  resetPassword,
  roleIdByKey,
  seedTestUsers,
  setUserActive,
  updateRolePermissions,
  updateUser,
  LOGIN_LOCK_MS,
  createInitialAdmin,
} from './index';
import { sessions, users } from './schema';

function auditFor(db: ReturnType<typeof createTestDb>, entityType: string, action: string) {
  return db.select().from(auditLog).all().filter((r) => r.entityType === entityType && r.action === action);
}

describe('Anmeldung', () => {
  it('meldet mit richtigem Passwort an und liefert die Rechte der Rolle', () => {
    const db = createTestDb();
    const actor = actorFor(db, 'rezeption');
    expect(actor.roleName).toBe('Rezeption');
    expect(actor.permissions.has('reservations.write')).toBe(true);
    expect(actor.permissions.has('users.admin')).toBe(false);
  });

  it('ignoriert Groß-/Kleinschreibung und Leerzeichen im Login', () => {
    const db = createTestDb();
    expect(loginAs(db, '  Rezeption ', 'ascot-test').ok).toBe(true);
  });

  it('lehnt falsches Passwort und unbekannten Login gleich ab', () => {
    const db = createTestDb();
    expect(loginAs(db, 'rezeption', 'falsch')).toEqual({ ok: false, reason: 'invalid' });
    expect(loginAs(db, 'niemand', 'falsch')).toEqual({ ok: false, reason: 'invalid' });
    expect(auditFor(db, 'session', 'login_failed')).toHaveLength(2);
  });

  it('sperrt nach 5 Fehlversuchen für 1 Minute, auch mit richtigem Passwort', () => {
    const db = createTestDb();
    const clock = new TestClock();
    for (let i = 0; i < 4; i++) expect(loginAs(db, 'rezeption', 'falsch', clock.now)).toEqual({ ok: false, reason: 'invalid' });
    const fifth = loginAs(db, 'rezeption', 'falsch', clock.now);
    expect(fifth.ok).toBe(false);
    expect(fifth.ok === false && fifth.reason).toBe('locked');
    expect(loginAs(db, 'rezeption', 'ascot-test', clock.now).ok).toBe(false);
    clock.advance(LOGIN_LOCK_MS - 1000);
    expect(loginAs(db, 'rezeption', 'ascot-test', clock.now).ok).toBe(false);
    clock.advance(2000);
    expect(loginAs(db, 'rezeption', 'ascot-test', clock.now).ok).toBe(true);
  });

  it('setzt den Zähler nach erfolgreicher Anmeldung zurück', () => {
    const db = createTestDb();
    const clock = new TestClock();
    for (let i = 0; i < 4; i++) loginAs(db, 'rezeption', 'falsch', clock.now);
    expect(loginAs(db, 'rezeption', 'ascot-test', clock.now).ok).toBe(true);
    for (let i = 0; i < 4; i++) expect(loginAs(db, 'rezeption', 'falsch', clock.now)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('zählt alte Fehlversuche nicht mit', () => {
    const db = createTestDb();
    const clock = new TestClock();
    for (let i = 0; i < 4; i++) loginAs(db, 'rezeption', 'falsch', clock.now);
    clock.advance(16 * 60_000);
    expect(loginAs(db, 'rezeption', 'falsch', clock.now)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('Sitzung bleibt ohne Ablauf gültig und endet mit dem Abmelden', () => {
    const db = createTestDb();
    const result = loginAs(db, 'manager', 'ascot-test');
    if (!result.ok) throw new Error('login');
    const inAYear = new Date(Date.now() + 365 * 86_400_000);
    expect(db.transaction((tx) => authenticate(tx, result.token, inAYear))).not.toBeNull();
    run(db, systemActor('test'), (ctx) => logout(ctx, result.token));
    expect(db.transaction((tx) => authenticate(tx, result.token, new Date()))).toBeNull();
    expect(auditFor(db, 'session', 'logout')).toHaveLength(1);
  });

  it('speichert das Token nur als Hash', () => {
    const db = createTestDb();
    const result = loginAs(db, 'manager', 'ascot-test');
    if (!result.ok) throw new Error('login');
    const stored = db.select().from(sessions).all();
    expect(stored.some((s) => s.tokenHash === result.token)).toBe(false);
  });

  it('deaktivierter Benutzer kann sich nicht anmelden', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    const hk = db.select().from(users).where(eq(users.login, 'hk')).get()!;
    run(db, admin, (ctx) => setUserActive(ctx, hk.id, false));
    expect(loginAs(db, 'hk', 'ascot-test')).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('Rechteprüfung in den Services', () => {
  const cases: { name: string; call: (ctx: Parameters<typeof listUsers>[0], db: ReturnType<typeof createTestDb>) => unknown }[] = [
    { name: 'listUsers', call: (ctx) => listUsers(ctx) },
    { name: 'createUser', call: (ctx, db) => createUser(ctx, { login: 'neu', displayName: 'Neu', roleId: rid(db, 'reception'), password: 'geheim123' }) },
    { name: 'updateUser', call: (ctx, db) => updateUser(ctx, uid(db, 'hk'), { displayName: 'X', roleId: rid(db, 'reception') }) },
    { name: 'setUserActive', call: (ctx, db) => setUserActive(ctx, uid(db, 'hk'), false) },
    { name: 'resetPassword', call: (ctx, db) => resetPassword(ctx, uid(db, 'hk'), 'neuespasswort') },
    { name: 'listRoles', call: (ctx) => listRoles(ctx) },
    { name: 'updateRolePermissions', call: (ctx, db) => updateRolePermissions(ctx, rid(db, 'reception'), []) },
  ];

  for (const c of cases) {
    it(`${c.name}: ohne users.admin abgelehnt, mit erlaubt`, () => {
      const db = createTestDb();
      for (const login of ['manager', 'rezeption', 'hk', 'buchhaltung']) {
        const actor = actorFor(db, login);
        expect(() => run(db, actor, (ctx) => c.call(ctx, db))).toThrow(PermissionDeniedError);
      }
      const admin = actorFor(db, 'admin');
      expect(() => run(db, admin, (ctx) => c.call(ctx, db))).not.toThrow();
    });
  }

  it('listAuditEntries: nur mit audit.read (Admin, Manager, Buchhaltung)', () => {
    const db = createTestDb();
    for (const login of ['admin', 'manager', 'buchhaltung']) {
      expect(() => run(db, actorFor(db, login), (ctx) => listAuditEntries(ctx, {}))).not.toThrow();
    }
    for (const login of ['rezeption', 'hk']) {
      expect(() => run(db, actorFor(db, login), (ctx) => listAuditEntries(ctx, {}))).toThrow(PermissionDeniedError);
    }
  });

  it('abgelehnter Aufruf schreibt nichts', () => {
    const db = createTestDb();
    const before = db.select().from(auditLog).all().length;
    const actor = actorFor(db, 'rezeption');
    const afterLogin = db.select().from(auditLog).all().length;
    expect(afterLogin).toBe(before + 1);
    expect(() => run(db, actor, (ctx) => createUser(ctx, { login: 'x1', displayName: 'X', roleId: rid(db, 'reception'), password: 'geheim123' }))).toThrow();
    expect(db.select().from(auditLog).all().length).toBe(afterLogin);
    expect(db.select().from(users).where(eq(users.login, 'x1')).get()).toBeUndefined();
  });
});

function rid(db: ReturnType<typeof createTestDb>, key: Parameters<typeof roleIdByKey>[1]): string {
  return asSystem(db, (ctx) => roleIdByKey(ctx, key));
}
function uid(db: ReturnType<typeof createTestDb>, login: string): string {
  return db.select().from(users).where(eq(users.login, login)).get()!.id;
}

describe('Benutzerverwaltung', () => {
  it('legt Benutzer mit Audit an, ohne Passwort-Hash im Protokoll', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    const created = run(db, admin, (ctx) => createUser(ctx, { login: 'Anna.M', displayName: 'Anna M.', roleId: rid(db, 'reception'), password: 'startpasswort' }));
    expect(created.login).toBe('anna.m');
    expect(created.mustChangePassword).toBe(true);
    const entry = auditFor(db, 'user', 'create').find((e) => e.entityId === created.id)!;
    expect(entry.userId).toBe(admin.userId);
    expect(JSON.stringify(entry)).not.toContain('argon2');
    expect(entry.after).toMatchObject({ login: 'anna.m', displayName: 'Anna M.' });
  });

  it('prüft Login, Name und Passwortlänge', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    try {
      run(db, admin, (ctx) => createUser(ctx, { login: 'a b', displayName: ' ', roleId: rid(db, 'reception'), password: 'kurz' }));
      throw new Error('erwartet ValidationError');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).fieldErrors).toEqual({
        login: 'errors.loginInvalid',
        displayName: 'errors.required',
        password: 'errors.passwordTooShort',
      });
    }
  });

  it('Login ist eindeutig', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    expect(() => run(db, admin, (ctx) => createUser(ctx, { login: 'REZEPTION', displayName: 'X', roleId: rid(db, 'reception'), password: 'geheim123' }))).toThrow(ValidationError);
  });

  it('ändert Rolle und Namen mit Vorher/Nachher im Audit', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => updateUser(ctx, uid(db, 'hk'), { displayName: 'Maria K.', roleId: rid(db, 'reception') }));
    const entry = auditFor(db, 'user', 'update')[0]!;
    expect(entry.before).toMatchObject({ displayName: 'Test Housekeeping-Leitung', roleId: rid(db, 'housekeeping_lead') });
    expect(entry.after).toMatchObject({ displayName: 'Maria K.', roleId: rid(db, 'reception') });
  });

  it('ohne Änderung entsteht kein Audit-Eintrag', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => updateUser(ctx, uid(db, 'hk'), { displayName: 'Test Housekeeping-Leitung', roleId: rid(db, 'housekeeping_lead') }));
    expect(auditFor(db, 'user', 'update')).toHaveLength(0);
  });

  it('deaktiviert statt zu löschen und beendet die Sitzungen', () => {
    const db = createTestDb();
    const hkLogin = loginAs(db, 'hk', 'ascot-test');
    if (!hkLogin.ok) throw new Error();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => setUserActive(ctx, uid(db, 'hk'), false));
    expect(db.select().from(users).where(eq(users.login, 'hk')).get()?.active).toBe(false);
    expect(db.transaction((tx) => authenticate(tx, hkLogin.token, new Date()))).toBeNull();
    run(db, admin, (ctx) => setUserActive(ctx, uid(db, 'hk'), true));
    expect(loginAs(db, 'hk', 'ascot-test').ok).toBe(true);
  });

  it('schützt den letzten aktiven Admin', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    expect(() => run(db, admin, (ctx) => setUserActive(ctx, admin.userId, false))).toThrow(DomainError);
    expect(() => run(db, admin, (ctx) => updateUser(ctx, admin.userId, { displayName: 'A', roleId: rid(db, 'manager') }))).toThrow(
      expect.objectContaining({ messageKey: 'errors.lastAdmin' }),
    );
    // Mit einem zweiten Admin geht es.
    const second = run(db, admin, (ctx) => createUser(ctx, { login: 'admin2', displayName: 'Zweiter Admin', roleId: rid(db, 'admin'), password: 'geheim123' }));
    run(db, admin, (ctx) => updateUser(ctx, second.id, { displayName: 'Zweiter Admin', roleId: rid(db, 'admin') }));
    expect(() => run(db, admin, (ctx) => updateUser(ctx, admin.userId, { displayName: 'A', roleId: rid(db, 'manager') }))).not.toThrow();
  });

  it('niemand deaktiviert sich selbst', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => createUser(ctx, { login: 'admin2', displayName: 'Zweiter Admin', roleId: rid(db, 'admin'), password: 'geheim123' }));
    expect(() => run(db, admin, (ctx) => setUserActive(ctx, admin.userId, false))).toThrow(
      expect.objectContaining({ messageKey: 'errors.cannotDeactivateSelf' }),
    );
  });

  it('Passwort-Reset verlangt Wechsel und beendet Sitzungen; bis dahin keine Rechte', () => {
    const db = createTestDb();
    const before = loginAs(db, 'rezeption', 'ascot-test');
    if (!before.ok) throw new Error();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => resetPassword(ctx, uid(db, 'rezeption'), 'temporaer1'));
    expect(db.transaction((tx) => authenticate(tx, before.token, new Date()))).toBeNull();
    expect(loginAs(db, 'rezeption', 'ascot-test').ok).toBe(false);
    const fresh = loginAs(db, 'rezeption', 'temporaer1');
    if (!fresh.ok) throw new Error();
    expect(fresh.mustChangePassword).toBe(true);
    const actor = db.transaction((tx) => authenticate(tx, fresh.token, new Date()))!;
    expect(actor.permissions.size).toBe(0);
    run(db, actor, (ctx) => changeOwnPassword(ctx, { currentPassword: 'temporaer1', newPassword: 'meinneues1', currentToken: fresh.token }));
    const after = db.transaction((tx) => authenticate(tx, fresh.token, new Date()))!;
    expect(after.mustChangePassword).toBe(false);
    expect(after.permissions.has('reservations.write')).toBe(true);
    const entries = auditFor(db, 'user', 'password_reset').concat(auditFor(db, 'user', 'password_change'));
    expect(entries).toHaveLength(2);
    expect(JSON.stringify(entries)).not.toMatch(/argon2|temporaer1|meinneues1/);
  });

  it('eigenes Passwort ändern prüft das alte Passwort', () => {
    const db = createTestDb();
    const actor = actorFor(db, 'hk');
    expect(() => run(db, actor, (ctx) => changeOwnPassword(ctx, { currentPassword: 'falsch', newPassword: 'meinneues1' }))).toThrow(ValidationError);
    expect(() => run(db, actor, (ctx) => changeOwnPassword(ctx, { currentPassword: 'ascot-test', newPassword: 'ascot-test' }))).toThrow(ValidationError);
    expect(() => run(db, actor, (ctx) => changeOwnPassword(ctx, { currentPassword: 'ascot-test', newPassword: 'kurz' }))).toThrow(ValidationError);
  });
});

describe('Rollen', () => {
  it('Rechte einer Rolle ändern wirkt sofort und steht im Audit', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    const roleId = rid(db, 'housekeeping_lead');
    run(db, admin, (ctx) => updateRolePermissions(ctx, roleId, ['housekeeping.lists', 'reports.housekeeping', 'audit.read']));
    expect(actorFor(db, 'hk').permissions.has('audit.read')).toBe(true);
    expect(actorFor(db, 'hk').permissions.has('payroll.run')).toBe(false);
    const entry = auditFor(db, 'role', 'update')[0]!;
    expect(entry.before).toMatchObject({ permissions: ['housekeeping.lists', 'payroll.run', 'payroll.read', 'reports.housekeeping'] });
    expect(entry.after).toMatchObject({ permissions: ['housekeeping.lists', 'reports.housekeeping', 'audit.read'] });
  });

  it('die Admin-Rolle behält users.admin', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    expect(() => run(db, admin, (ctx) => updateRolePermissions(ctx, rid(db, 'admin'), ['audit.read']))).toThrow(ValidationError);
  });

  it('unbekannte Rechte-Codes werden abgelehnt', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    expect(() => run(db, admin, (ctx) => updateRolePermissions(ctx, rid(db, 'reception'), ['gibt.es.nicht']))).toThrow(ValidationError);
  });

  it('zählt Benutzer je Rolle', () => {
    const db = createTestDb();
    const roles = run(db, actorFor(db, 'admin'), (ctx) => listRoles(ctx));
    expect(roles.map((r) => [r.name, r.userCount])).toEqual([
      ['Admin', 1],
      ['Manager', 1],
      ['Rezeption', 1],
      ['Housekeeping-Leitung', 1],
      ['Buchhaltung', 1],
    ]);
  });
});

describe('Seed und Installation', () => {
  it('Testbenutzer sind mehrfach ausführbar ohne Dubletten', () => {
    const db = createTestDb();
    expect(asSystem(db, (ctx) => seedTestUsers(ctx))).toBe(0);
    expect(db.select().from(users).all()).toHaveLength(5);
  });

  it('Erst-Admin nur ohne vorhandene Benutzer, mit Einmal-Passwort und Wechselpflicht', () => {
    const db = createTestDb({ testUsers: false });
    const first = asSystem(db, (ctx) => createInitialAdmin(ctx));
    expect(first?.login).toBe('admin');
    expect(first?.password).toMatch(/^[A-Za-z2-9]{12}$/);
    expect(asSystem(db, (ctx) => createInitialAdmin(ctx))).toBeNull();
    const result = loginAs(db, 'admin', first!.password);
    expect(result.ok && result.mustChangePassword).toBe(true);
  });
});
