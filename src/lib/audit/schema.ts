import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Änderungsprotokoll. Nur INSERT erlaubt: UPDATE und DELETE brechen Trigger ab
 * (Migration 0001_audit_append_only.sql, D-032).
 */
export const auditLog = sqliteTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    at: text('at').notNull(),
    userId: text('user_id'),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    before: text('before', { mode: 'json' }),
    after: text('after', { mode: 'json' }),
    ip: text('ip'),
  },
  (t) => [
    index('audit_log_at_idx').on(t.at),
    index('audit_log_entity_idx').on(t.entityType, t.entityId),
    index('audit_log_user_idx').on(t.userId, t.at),
  ],
);

export type AuditRow = typeof auditLog.$inferSelect;
