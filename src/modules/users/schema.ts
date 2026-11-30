import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { baseColumns } from '@/lib/db/columns';

export const roles = sqliteTable(
  'roles',
  {
    ...baseColumns(),
    /** Fester Schlüssel der Standardrollen (admin, manager, …); leer bei eigenen Rollen. */
    key: text('key'),
    name: text('name').notNull(),
    permissions: text('permissions', { mode: 'json' }).$type<string[]>().notNull(),
    isSystem: integer('is_system', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [uniqueIndex('roles_name_uq').on(t.name), uniqueIndex('roles_key_uq').on(t.key)],
);

export const users = sqliteTable(
  'users',
  {
    ...baseColumns(),
    login: text('login').notNull(),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name').notNull(),
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    lastLoginAt: text('last_login_at'),
    mustChangePassword: integer('must_change_password', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [uniqueIndex('users_login_uq').on(t.login)],
);

/** Sitzungen ohne Ablauf (D-020, D-029); enden durch Abmelden, Deaktivieren, Passwort-Reset. */
export const sessions = sqliteTable(
  'sessions',
  {
    ...baseColumns(),
    tokenHash: text('token_hash').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    lastSeenAt: text('last_seen_at').notNull(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    revokedAt: text('revoked_at'),
  },
  (t) => [uniqueIndex('sessions_token_hash_uq').on(t.tokenHash), index('sessions_user_idx').on(t.userId)],
);

/** Login-Ratenbegrenzung: 5 Fehlversuche → 1 Minute Sperre (SPEC 6.12). */
export const loginThrottle = sqliteTable(
  'login_throttle',
  {
    ...baseColumns(),
    key: text('key').notNull(),
    failedCount: integer('failed_count').notNull().default(0),
    lastFailedAt: text('last_failed_at'),
    lockedUntil: text('locked_until'),
  },
  (t) => [uniqueIndex('login_throttle_key_uq').on(t.key)],
);

export type RoleRow = typeof roles.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
