import { eq } from 'drizzle-orm';
import { recordAudit } from '@/lib/audit';
import { hashPassword } from '@/lib/auth/password';
import { generateOneTimePassword } from '@/lib/auth/token';
import { newId } from '@/lib/db/columns';
import { DEFAULT_ROLES, type RoleKey } from '@/lib/permissions/roles';
import type { ServiceContext } from '@/lib/service/context';
import { roles, users } from './schema';

/** Legt fehlende Standardrollen an. Bestehende Rollen bleiben unverändert (dann gilt die DB). */
export function seedRoles(ctx: ServiceContext): number {
  let created = 0;
  const nowIso = ctx.now().toISOString();
  for (const role of DEFAULT_ROLES) {
    const exists = ctx.tx.select({ id: roles.id }).from(roles).where(eq(roles.key, role.key)).get();
    if (exists) continue;
    const id = newId();
    ctx.tx
      .insert(roles)
      .values({ id, key: role.key, name: role.name, permissions: role.permissions, isSystem: true, createdAt: nowIso, updatedAt: nowIso })
      .run();
    recordAudit(ctx, { entityType: 'role', entityId: id, action: 'create', after: { name: role.name, permissions: role.permissions } });
    created++;
  }
  return created;
}

export function roleIdByKey(ctx: ServiceContext, key: RoleKey): string {
  const row = ctx.tx.select({ id: roles.id }).from(roles).where(eq(roles.key, key)).get();
  if (!row) throw new Error(`Rolle ${key} fehlt – erst seedRoles ausführen`);
  return row.id;
}

/** Gemeinsames Passwort der Testbenutzer (nur Entwicklung und Abnahme, nie im Echtbetrieb). */
export const TEST_PASSWORD = 'ascot-test';

export const TEST_USERS: { login: string; displayName: string; role: RoleKey }[] = [
  { login: 'admin', displayName: 'Test Admin', role: 'admin' },
  { login: 'manager', displayName: 'Test Manager', role: 'manager' },
  { login: 'rezeption', displayName: 'Test Rezeption', role: 'reception' },
  { login: 'hk', displayName: 'Test Housekeeping-Leitung', role: 'housekeeping_lead' },
  { login: 'buchhaltung', displayName: 'Test Buchhaltung', role: 'accounting' },
];

function insertUser(
  ctx: ServiceContext,
  input: { login: string; displayName: string; roleId: string; password: string; mustChangePassword: boolean },
): string {
  const nowIso = ctx.now().toISOString();
  const id = newId();
  ctx.tx
    .insert(users)
    .values({
      id,
      login: input.login,
      displayName: input.displayName,
      roleId: input.roleId,
      passwordHash: hashPassword(input.password),
      active: true,
      mustChangePassword: input.mustChangePassword,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .run();
  recordAudit(ctx, {
    entityType: 'user',
    entityId: id,
    action: 'create',
    after: { login: input.login, displayName: input.displayName, roleId: input.roleId, active: true, mustChangePassword: input.mustChangePassword },
  });
  return id;
}

/** Testbenutzer je Rolle (D-037). Vorhandene Logins werden übersprungen. */
export function seedTestUsers(ctx: ServiceContext): number {
  let created = 0;
  for (const u of TEST_USERS) {
    const exists = ctx.tx.select({ id: users.id }).from(users).where(eq(users.login, u.login)).get();
    if (exists) continue;
    insertUser(ctx, { login: u.login, displayName: u.displayName, roleId: roleIdByKey(ctx, u.role), password: TEST_PASSWORD, mustChangePassword: false });
    created++;
  }
  return created;
}

/**
 * Installation: legt den Benutzer „admin“ mit Einmal-Passwort an, wenn es noch keinen
 * Benutzer gibt. Gibt das Passwort zurück (wird einmal in der Konsole gezeigt).
 */
export function createInitialAdmin(ctx: ServiceContext): { login: string; password: string } | null {
  const anyUser = ctx.tx.select({ id: users.id }).from(users).limit(1).get();
  if (anyUser) return null;
  const password = generateOneTimePassword();
  insertUser(ctx, { login: 'admin', displayName: 'Administrator', roleId: roleIdByKey(ctx, 'admin'), password, mustChangePassword: true });
  return { login: 'admin', password };
}
