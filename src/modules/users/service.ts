import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { distinctAuditValues, queryAudit, recordAudit, type AuditFilter, type AuditRow } from '@/lib/audit';
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from '@/lib/auth/password';
import { hashToken, newSessionToken } from '@/lib/auth/token';
import type { Tx } from '@/lib/db/client';
import { newId } from '@/lib/db/columns';
import { DomainError, NotAuthenticatedError, NotFoundError, ValidationError } from '@/lib/errors';
import type { MessageKey } from '@/lib/i18n';
import { isPermission, PERMISSIONS, type Permission } from '@/lib/permissions/codes';
import { requirePermission } from '@/lib/permissions/require';
import { DEFAULT_ROLES } from '@/lib/permissions/roles';
import type { ServiceContext, UserActor } from '@/lib/service/context';
import { USERS_PERMISSIONS } from './permissions';
import { loginThrottle, roles, sessions, users, type RoleRow, type UserRow } from './schema';

// ---------------------------------------------------------------------------
// Anmeldung und Sitzungen
// ---------------------------------------------------------------------------

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCK_MS = 60_000;
/** Fehlversuche, die länger zurückliegen, zählen nicht mehr mit. */
export const LOGIN_FAILURE_WINDOW_MS = 15 * 60_000;
/** last_seen_at wird höchstens alle 5 Minuten geschrieben. */
const SESSION_TOUCH_MS = 5 * 60_000;

export function normalizeLogin(login: string): string {
  return login.trim().toLowerCase();
}

export type LoginResult =
  | { ok: true; token: string; userId: string; mustChangePassword: boolean }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'locked'; lockedUntil: string };

let dummyHash: string | null = null;
/** Gleiche Rechenzeit für unbekannte Logins, damit die Antwortzeit nichts verrät. */
function burnPasswordCheck(password: string): void {
  dummyHash ??= hashPassword('dummy-password-for-timing');
  verifyPassword(dummyHash, password);
}

export function login(
  ctx: ServiceContext,
  input: { login: string; password: string; userAgent?: string | null },
): LoginResult {
  const key = normalizeLogin(input.login);
  const now = ctx.now();
  const nowIso = now.toISOString();
  const throttle = ctx.tx.select().from(loginThrottle).where(eq(loginThrottle.key, key)).get();

  if (throttle?.lockedUntil && throttle.lockedUntil > nowIso) {
    return { ok: false, reason: 'locked', lockedUntil: throttle.lockedUntil };
  }

  const user = ctx.tx.select().from(users).where(eq(users.login, key)).get();
  let valid = false;
  if (user && user.active) valid = verifyPassword(user.passwordHash, input.password);
  else burnPasswordCheck(input.password);

  if (!valid) {
    const recent =
      throttle?.lastFailedAt && now.getTime() - Date.parse(throttle.lastFailedAt) < LOGIN_FAILURE_WINDOW_MS;
    const failed = (recent ? throttle.failedCount : 0) + 1;
    const lockedUntil = failed >= LOGIN_MAX_FAILURES ? new Date(now.getTime() + LOGIN_LOCK_MS).toISOString() : null;
    const values = {
      failedCount: lockedUntil ? 0 : failed,
      lastFailedAt: nowIso,
      lockedUntil,
      updatedAt: nowIso,
    };
    if (throttle) {
      ctx.tx.update(loginThrottle).set(values).where(eq(loginThrottle.id, throttle.id)).run();
    } else {
      ctx.tx
        .insert(loginThrottle)
        .values({ id: newId(), key, createdAt: nowIso, ...values })
        .run();
    }
    recordAudit(ctx, {
      entityType: 'session',
      entityId: key,
      action: 'login_failed',
      after: { login: key, locked: lockedUntil !== null },
      userId: user?.id ?? null,
    });
    return lockedUntil ? { ok: false, reason: 'locked', lockedUntil } : { ok: false, reason: 'invalid' };
  }

  if (throttle && (throttle.failedCount > 0 || throttle.lockedUntil)) {
    ctx.tx
      .update(loginThrottle)
      .set({ failedCount: 0, lockedUntil: null, updatedAt: nowIso })
      .where(eq(loginThrottle.id, throttle.id))
      .run();
  }

  const token = newSessionToken();
  const sessionId = newId();
  ctx.tx
    .insert(sessions)
    .values({
      id: sessionId,
      tokenHash: hashToken(token),
      userId: user!.id,
      lastSeenAt: nowIso,
      ip: ctx.ip,
      userAgent: input.userAgent?.slice(0, 300) ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: user!.id,
      updatedBy: user!.id,
    })
    .run();
  ctx.tx.update(users).set({ lastLoginAt: nowIso }).where(eq(users.id, user!.id)).run();
  recordAudit(ctx, {
    entityType: 'session',
    entityId: sessionId,
    action: 'login',
    after: { login: key },
    userId: user!.id,
  });
  return { ok: true, token, userId: user!.id, mustChangePassword: user!.mustChangePassword };
}

/** Prüft ein Sitzungs-Token und liefert den angemeldeten Benutzer samt Rechten. */
export function authenticate(tx: Tx, token: string, now: Date): UserActor | null {
  const row = tx
    .select({ session: sessions, user: users, role: roles })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.revokedAt)))
    .get();
  if (!row || !row.user.active) return null;

  if (now.getTime() - Date.parse(row.session.lastSeenAt) > SESSION_TOUCH_MS) {
    tx.update(sessions)
      .set({ lastSeenAt: now.toISOString() })
      .where(eq(sessions.id, row.session.id))
      .run();
  }

  const permissions = row.user.mustChangePassword
    ? new Set<Permission>()
    : new Set(row.role.permissions.filter(isPermission));
  return {
    kind: 'user',
    userId: row.user.id,
    login: row.user.login,
    displayName: row.user.displayName,
    roleId: row.role.id,
    roleName: row.role.name,
    permissions,
    mustChangePassword: row.user.mustChangePassword,
  };
}

export function logout(ctx: ServiceContext, token: string): void {
  const session = ctx.tx
    .select()
    .from(sessions)
    .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.revokedAt)))
    .get();
  if (!session) return;
  const nowIso = ctx.now().toISOString();
  ctx.tx.update(sessions).set({ revokedAt: nowIso, updatedAt: nowIso }).where(eq(sessions.id, session.id)).run();
  recordAudit(ctx, {
    entityType: 'session',
    entityId: session.id,
    action: 'logout',
    userId: session.userId,
  });
}

function revokeSessions(ctx: ServiceContext, userId: string, keepTokenHash?: string): void {
  const nowIso = ctx.now().toISOString();
  const conditions = [eq(sessions.userId, userId), isNull(sessions.revokedAt)];
  if (keepTokenHash) conditions.push(ne(sessions.tokenHash, keepTokenHash));
  ctx.tx
    .update(sessions)
    .set({ revokedAt: nowIso, updatedAt: nowIso })
    .where(and(...conditions))
    .run();
}

// ---------------------------------------------------------------------------
// Benutzerverwaltung
// ---------------------------------------------------------------------------

export interface UserView {
  id: string;
  login: string;
  displayName: string;
  roleId: string;
  roleName: string;
  active: boolean;
  lastLoginAt: string | null;
  mustChangePassword: boolean;
}

/** Öffentliche Sicht ohne Passwort-Hash (auch für das Audit). */
function snapshot(user: UserRow) {
  return {
    login: user.login,
    displayName: user.displayName,
    roleId: user.roleId,
    active: user.active,
    mustChangePassword: user.mustChangePassword,
  };
}

const loginSchema = z
  .string()
  .transform(normalizeLogin)
  .pipe(z.string().regex(/^[a-z0-9._-]{2,32}$/));
const displayNameSchema = z.string().trim().min(1).max(80);

function validatePassword(password: string, field = 'password'): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new ValidationError({ [field]: 'errors.passwordTooShort' });
  }
}

function getUserRow(tx: Tx, id: string): UserRow {
  const user = tx.select().from(users).where(eq(users.id, id)).get();
  if (!user) throw new NotFoundError('user');
  return user;
}

function getRoleRow(tx: Tx, id: string): RoleRow {
  const role = tx.select().from(roles).where(eq(roles.id, id)).get();
  if (!role) throw new NotFoundError('role');
  return role;
}

/**
 * Anzahl aktiver Benutzer mit Recht users.admin, nach einer gedachten Änderung.
 * Schützt davor, dass sich das System selbst die Verwaltung entzieht.
 */
function countActiveAdmins(
  tx: Tx,
  change: { userId?: string; roleId?: string; active?: boolean; roleOverride?: { id: string; permissions: string[] } } = {},
): number {
  const rows = tx
    .select({ id: users.id, active: users.active, roleId: users.roleId, permissions: roles.permissions })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .all();
  const allRoles = tx.select().from(roles).all();
  const permsOf = (roleId: string): string[] => {
    if (change.roleOverride?.id === roleId) return change.roleOverride.permissions;
    return allRoles.find((r) => r.id === roleId)?.permissions ?? [];
  };
  return rows.filter((r) => {
    const isTarget = r.id === change.userId;
    const active = isTarget && change.active !== undefined ? change.active : r.active;
    const roleId = isTarget && change.roleId ? change.roleId : r.roleId;
    return active && permsOf(roleId).includes('users.admin');
  }).length;
}

export function listUsers(ctx: ServiceContext): UserView[] {
  requirePermission(ctx, USERS_PERMISSIONS.manage);
  return ctx.tx
    .select({ user: users, roleName: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .orderBy(asc(users.displayName))
    .all()
    .map(({ user, roleName }) => ({
      id: user.id,
      login: user.login,
      displayName: user.displayName,
      roleId: user.roleId,
      roleName,
      active: user.active,
      lastLoginAt: user.lastLoginAt,
      mustChangePassword: user.mustChangePassword,
    }));
}

export function getUser(ctx: ServiceContext, id: string): UserView {
  requirePermission(ctx, USERS_PERMISSIONS.manage);
  const found = listUsers(ctx).find((u) => u.id === id);
  if (!found) throw new NotFoundError('user');
  return found;
}

export interface CreateUserInput {
  login: string;
  displayName: string;
  roleId: string;
  /** Vom Admin vergebenes Startpasswort; muss bei der ersten Anmeldung geändert werden. */
  password: string;
  mustChangePassword?: boolean;
}

export function createUser(ctx: ServiceContext, input: CreateUserInput): UserView {
  requirePermission(ctx, USERS_PERMISSIONS.manage);
  const fieldErrors: Record<string, MessageKey> = {};
  const loginResult = loginSchema.safeParse(input.login);
  if (!loginResult.success) fieldErrors.login = 'errors.loginInvalid';
  const nameResult = displayNameSchema.safeParse(input.displayName);
  if (!nameResult.success) fieldErrors.displayName = 'errors.required';
  if (input.password.length < MIN_PASSWORD_LENGTH) fieldErrors.password = 'errors.passwordTooShort';
  if (loginResult.success) {
    const taken = ctx.tx.select({ id: users.id }).from(users).where(eq(users.login, loginResult.data)).get();
    if (taken) fieldErrors.login = 'errors.loginTaken';
  }
  if (Object.keys(fieldErrors).length) throw new ValidationError(fieldErrors);
  getRoleRow(ctx.tx, input.roleId);

  const nowIso = ctx.now().toISOString();
  const actorId = ctx.actor.kind === 'user' ? ctx.actor.userId : null;
  const row: UserRow = {
    id: newId(),
    login: loginResult.data!,
    displayName: nameResult.data!,
    roleId: input.roleId,
    passwordHash: hashPassword(input.password),
    active: true,
    lastLoginAt: null,
    mustChangePassword: input.mustChangePassword ?? true,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: actorId,
    updatedBy: actorId,
  };
  ctx.tx.insert(users).values(row).run();
  recordAudit(ctx, { entityType: 'user', entityId: row.id, action: 'create', after: snapshot(row) });
  ctx.events.emit('user.changed', { userId: row.id, action: 'create' });
  return getUserViewUnchecked(ctx.tx, row.id);
}

function getUserViewUnchecked(tx: Tx, id: string): UserView {
  const row = tx
    .select({ user: users, roleName: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(eq(users.id, id))
    .get();
  if (!row) throw new NotFoundError('user');
  const { user, roleName } = row;
  return {
    id: user.id,
    login: user.login,
    displayName: user.displayName,
    roleId: user.roleId,
    roleName,
    active: user.active,
    lastLoginAt: user.lastLoginAt,
    mustChangePassword: user.mustChangePassword,
  };
}

function updateUserRow(ctx: ServiceContext, before: UserRow, changes: Partial<UserRow>, action: string): UserRow {
  const nowIso = ctx.now().toISOString();
  const actorId = ctx.actor.kind === 'user' ? ctx.actor.userId : null;
  ctx.tx
    .update(users)
    .set({ ...changes, updatedAt: nowIso, updatedBy: actorId })
    .where(eq(users.id, before.id))
    .run();
  const after = getUserRow(ctx.tx, before.id);
  recordAudit(ctx, { entityType: 'user', entityId: before.id, action, before: snapshot(before), after: snapshot(after) });
  ctx.events.emit('user.changed', { userId: before.id, action });
  return after;
}

export function updateUser(ctx: ServiceContext, id: string, input: { displayName: string; roleId: string }): UserView {
  requirePermission(ctx, USERS_PERMISSIONS.manage);
  const before = getUserRow(ctx.tx, id);
  const name = displayNameSchema.safeParse(input.displayName);
  if (!name.success) throw new ValidationError({ displayName: 'errors.required' });
  getRoleRow(ctx.tx, input.roleId);
  if (input.roleId !== before.roleId && countActiveAdmins(ctx.tx, { userId: id, roleId: input.roleId }) === 0) {
    throw new DomainError('errors.lastAdmin');
  }
  if (name.data === before.displayName && input.roleId === before.roleId) return getUserViewUnchecked(ctx.tx, id);
  updateUserRow(ctx, before, { displayName: name.data, roleId: input.roleId }, 'update');
  return getUserViewUnchecked(ctx.tx, id);
}

/** Benutzer werden nie gelöscht, nur deaktiviert (Audit-Bezug bleibt erhalten). */
export function setUserActive(ctx: ServiceContext, id: string, active: boolean): UserView {
  requirePermission(ctx, USERS_PERMISSIONS.manage);
  const before = getUserRow(ctx.tx, id);
  if (before.active === active) return getUserViewUnchecked(ctx.tx, id);
  if (!active) {
    if (ctx.actor.kind === 'user' && ctx.actor.userId === id) throw new DomainError('errors.cannotDeactivateSelf');
    if (countActiveAdmins(ctx.tx, { userId: id, active: false }) === 0) throw new DomainError('errors.lastAdmin');
  }
  updateUserRow(ctx, before, { active }, active ? 'activate' : 'deactivate');
  if (!active) revokeSessions(ctx, id);
  return getUserViewUnchecked(ctx.tx, id);
}

/** Admin vergibt ein neues Startpasswort; alle Sitzungen des Benutzers enden. */
export function resetPassword(ctx: ServiceContext, id: string, newPassword: string): void {
  requirePermission(ctx, USERS_PERMISSIONS.manage);
  const before = getUserRow(ctx.tx, id);
  validatePassword(newPassword);
  updateUserRow(
    ctx,
    before,
    { passwordHash: hashPassword(newPassword), mustChangePassword: true },
    'password_reset',
  );
  revokeSessions(ctx, id);
}

/** Eigenes Passwort ändern; erlaubt auch mit Einmal-Passwort. Andere Sitzungen enden. */
export function changeOwnPassword(
  ctx: ServiceContext,
  input: { currentPassword: string; newPassword: string; currentToken?: string },
): void {
  if (ctx.actor.kind !== 'user') throw new NotAuthenticatedError();
  const before = getUserRow(ctx.tx, ctx.actor.userId);
  if (!verifyPassword(before.passwordHash, input.currentPassword)) {
    throw new ValidationError({ currentPassword: 'errors.passwordWrong' });
  }
  validatePassword(input.newPassword, 'newPassword');
  if (input.newPassword === input.currentPassword) {
    throw new ValidationError({ newPassword: 'errors.passwordUnchanged' });
  }
  updateUserRow(
    ctx,
    before,
    { passwordHash: hashPassword(input.newPassword), mustChangePassword: false },
    'password_change',
  );
  revokeSessions(ctx, before.id, input.currentToken ? hashToken(input.currentToken) : undefined);
}

// ---------------------------------------------------------------------------
// Rollen
// ---------------------------------------------------------------------------

export interface RoleView {
  id: string;
  key: string | null;
  name: string;
  permissions: Permission[];
  isSystem: boolean;
  userCount: number;
}

export function listRoles(ctx: ServiceContext): RoleView[] {
  requirePermission(ctx, USERS_PERMISSIONS.manage);
  return listRolesUnchecked(ctx.tx);
}

/** Standardrollen in der Reihenfolge der SPEC, eigene Rollen danach alphabetisch. */
function roleSortKey(role: RoleRow): string {
  const index = DEFAULT_ROLES.findIndex((d) => d.key === role.key);
  return index >= 0 ? `0${index}` : `1${role.name.toLowerCase()}`;
}

function listRolesUnchecked(tx: Tx): RoleView[] {
  const allUsers = tx.select({ roleId: users.roleId }).from(users).all();
  return tx
    .select()
    .from(roles)
    .all()
    .sort((a, b) => roleSortKey(a).localeCompare(roleSortKey(b)))
    .map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      permissions: r.permissions.filter(isPermission),
      isSystem: r.isSystem,
      userCount: allUsers.filter((u) => u.roleId === r.id).length,
    }));
}

export function updateRolePermissions(ctx: ServiceContext, roleId: string, permissions: string[]): RoleView {
  requirePermission(ctx, USERS_PERMISSIONS.manage);
  const before = getRoleRow(ctx.tx, roleId);
  const unknown = permissions.filter((p) => !isPermission(p));
  if (unknown.length) throw new ValidationError({ permissions: 'errors.unknownPermission' });
  // In der Reihenfolge der Code-Liste speichern: stabile Vorher/Nachher-Vergleiche.
  const next = PERMISSIONS.filter((p) => permissions.includes(p));
  if (before.key === 'admin' && !next.includes('users.admin')) {
    throw new ValidationError({ permissions: 'errors.adminRoleNeedsUsersAdmin' });
  }
  if (countActiveAdmins(ctx.tx, { roleOverride: { id: roleId, permissions: next } }) === 0) {
    throw new DomainError('errors.lastAdmin');
  }
  const previous = PERMISSIONS.filter((p) => before.permissions.includes(p));
  if (JSON.stringify(previous) !== JSON.stringify(next)) {
    const nowIso = ctx.now().toISOString();
    ctx.tx
      .update(roles)
      .set({ permissions: next, updatedAt: nowIso, updatedBy: ctx.actor.kind === 'user' ? ctx.actor.userId : null })
      .where(eq(roles.id, roleId))
      .run();
    recordAudit(ctx, {
      entityType: 'role',
      entityId: roleId,
      action: 'update',
      before: { name: before.name, permissions: previous },
      after: { name: before.name, permissions: next },
    });
    ctx.events.emit('role.changed', { roleId });
  }
  return listRolesUnchecked(ctx.tx).find((r) => r.id === roleId)!;
}

// ---------------------------------------------------------------------------
// Änderungsprotokoll (Ansicht)
// ---------------------------------------------------------------------------

export interface AuditEntryView extends AuditRow {
  userName: string | null;
}

export function listAuditEntries(ctx: ServiceContext, filter: AuditFilter): AuditEntryView[] {
  requirePermission(ctx, USERS_PERMISSIONS.auditRead);
  const names = new Map(
    ctx.tx
      .select({ id: users.id, name: users.displayName })
      .from(users)
      .all()
      .map((u) => [u.id, u.name]),
  );
  return queryAudit(ctx.tx, filter).map((row) => ({
    ...row,
    userName: row.userId ? (names.get(row.userId) ?? row.userId) : null,
  }));
}

export interface AuditFilterOptions {
  users: { id: string; name: string }[];
  entityTypes: string[];
  actions: string[];
}

export function auditFilterOptions(ctx: ServiceContext): AuditFilterOptions {
  requirePermission(ctx, USERS_PERMISSIONS.auditRead);
  return {
    users: ctx.tx
      .select({ id: users.id, name: users.displayName })
      .from(users)
      .orderBy(asc(users.displayName))
      .all(),
    entityTypes: distinctAuditValues(ctx.tx, 'entity_type'),
    actions: distinctAuditValues(ctx.tx, 'action'),
  };
}

/** Anzeigenamen aller Benutzer (für Verlaufsanzeigen anderer Module; enthält nur Namen). */
export function userDisplayNames(tx: Tx): Map<string, string> {
  return new Map(
    tx
      .select({ id: users.id, name: users.displayName })
      .from(users)
      .all()
      .map((u) => [u.id, u.name]),
  );
}
