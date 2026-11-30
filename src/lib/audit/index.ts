import { and, desc, eq, gte, isNull, lt, type SQL } from 'drizzle-orm';
import { newId } from '../db/columns';
import type { Tx } from '../db/client';
import { actorUserId, type ServiceContext } from '../service/context';
import { auditLog, type AuditRow } from './schema';

export { auditLog, type AuditRow } from './schema';

/** Felder, die nie im Klartext ins Protokoll gehören. */
const REDACTED_KEYS = new Set(['passwordHash', 'password', 'tokenHash', 'panEncrypted', 'pan']);
export const REDACTED = '[geschwärzt]';

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        REDACTED_KEYS.has(k) ? (v == null ? v : REDACTED) : redact(v),
      ]),
    );
  }
  return value;
}

export interface AuditInput {
  entityType: string;
  entityId: string;
  action: string;
  before?: unknown;
  after?: unknown;
  /** Abweichender Benutzer, z. B. bei der Anmeldung (dort ist der Akteur noch das System). */
  userId?: string | null;
}

/** Schreibt einen Eintrag ins Änderungsprotokoll, in derselben Transaktion wie die Änderung. */
export function recordAudit(ctx: ServiceContext, input: AuditInput): void {
  ctx.tx
    .insert(auditLog)
    .values({
      id: newId(),
      at: ctx.now().toISOString(),
      userId: input.userId !== undefined ? input.userId : actorUserId(ctx.actor),
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      before: input.before === undefined ? null : redact(input.before),
      after: input.after === undefined ? null : redact(input.after),
      ip: ctx.ip,
    })
    .run();
}

export interface AuditFilter {
  /** YYYY-MM-DDTHH:mm:ss.sssZ, einschließlich */
  fromIso?: string;
  /** ausschließlich */
  toIso?: string;
  userId?: string;
  /** Nur Einträge ohne Benutzer (Seed, Jobs). */
  systemOnly?: boolean;
  entityType?: string;
  entityId?: string;
  action?: string;
  limit?: number;
  offset?: number;
}

export function queryAudit(tx: Tx, filter: AuditFilter): AuditRow[] {
  const conditions: SQL[] = [];
  if (filter.fromIso) conditions.push(gte(auditLog.at, filter.fromIso));
  if (filter.toIso) conditions.push(lt(auditLog.at, filter.toIso));
  if (filter.userId) conditions.push(eq(auditLog.userId, filter.userId));
  if (filter.systemOnly) conditions.push(isNull(auditLog.userId));
  if (filter.entityType) conditions.push(eq(auditLog.entityType, filter.entityType));
  if (filter.entityId) conditions.push(eq(auditLog.entityId, filter.entityId));
  if (filter.action) conditions.push(eq(auditLog.action, filter.action));
  return tx
    .select()
    .from(auditLog)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(auditLog.at), desc(auditLog.id))
    .limit(filter.limit ?? 100)
    .offset(filter.offset ?? 0)
    .all();
}

export function distinctAuditValues(tx: Tx, column: 'entity_type' | 'action'): string[] {
  const col = column === 'entity_type' ? auditLog.entityType : auditLog.action;
  return tx
    .selectDistinct({ v: col })
    .from(auditLog)
    .orderBy(col)
    .all()
    .map((r) => r.v);
}

/** Geänderte Felder zwischen zwei Ständen (für die Vorher/Nachher-Ansicht). */
export function changedKeys(before: unknown, after: unknown): string[] {
  const b = (before && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === 'object' ? after : {}) as Record<string, unknown>;
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  return [...keys].filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k])).sort();
}
