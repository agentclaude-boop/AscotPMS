import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/lib/audit';
import type { Tx } from '@/lib/db/client';
import { newId } from '@/lib/db/columns';
import { DomainError } from '@/lib/errors';
import { requireAuthenticated, requirePermission } from '@/lib/permissions/require';
import type { ServiceContext } from '@/lib/service/context';
import { addDaysTo, isDay } from '@/lib/time/days';
import { parseInput } from '@/lib/validation';
import { SETTINGS_PERMISSIONS } from './permissions';
import { taxRates, type TaxCode, type TaxRateRow } from './schema';

export const TAX_CODES: TaxCode[] = ['reduced', 'standard', 'zero'];

export function listTaxRates(ctx: ServiceContext): TaxRateRow[] {
  requireAuthenticated(ctx);
  return ctx.tx.select().from(taxRates).orderBy(asc(taxRates.code), asc(taxRates.validFrom)).all();
}

/** Prozentsatz (Basispunkte) eines Codes zum Leistungsdatum. */
export function resolveTaxRate(tx: Tx, code: TaxCode, day: string): number {
  const row = tx
    .select()
    .from(taxRates)
    .where(eq(taxRates.code, code))
    .all()
    .find((r) => r.validFrom <= day && (r.validTo === null || r.validTo >= day));
  if (!row) throw new DomainError('errors.taxRateMissing', { code, day });
  return row.percentBp;
}

const newRateSchema = z.object({
  code: z.enum(['reduced', 'standard', 'zero']),
  percentBp: z.coerce.number().int().min(0).max(10_000),
  validFrom: z.string().refine(isDay),
  label: z.string().trim().min(1).max(60),
});

/**
 * Neuer Satz ab einem Datum (z. B. Steueränderung): der bisher offene Satz desselben Codes
 * endet am Vortag. Ältere Zeiträume bleiben unverändert (Rechnungen beziehen sich darauf).
 */
export function addTaxRate(ctx: ServiceContext, input: Record<string, unknown>): TaxRateRow {
  requirePermission(ctx, SETTINGS_PERMISSIONS.write);
  const data = parseInput(newRateSchema, input, { validFrom: 'errors.day', percentBp: 'errors.percent', label: 'errors.required' });
  const open = ctx.tx
    .select()
    .from(taxRates)
    .where(and(eq(taxRates.code, data.code), isNull(taxRates.validTo)))
    .get();
  if (open && open.validFrom >= data.validFrom) throw new DomainError('errors.taxRateNotAfterCurrent', { day: open.validFrom });
  const nowIso = ctx.now().toISOString();
  const actorId = ctx.actor.kind === 'user' ? ctx.actor.userId : null;
  if (open) {
    const validTo = addDaysTo(data.validFrom, -1);
    ctx.tx.update(taxRates).set({ validTo, updatedAt: nowIso, updatedBy: actorId }).where(eq(taxRates.id, open.id)).run();
    recordAudit(ctx, { entityType: 'tax_rate', entityId: open.id, action: 'update', before: { validTo: null }, after: { validTo } });
  }
  const row: TaxRateRow = { id: newId(), ...data, validTo: null, createdAt: nowIso, updatedAt: nowIso, createdBy: actorId, updatedBy: actorId };
  ctx.tx.insert(taxRates).values(row).run();
  recordAudit(ctx, { entityType: 'tax_rate', entityId: row.id, action: 'create', after: data });
  ctx.events.emit('settings.changed', { key: `tax_rate.${data.code}` });
  return row;
}

/** Seed: 7 %, 19 % und 0 % seit 1.1.2007 (Stand der Mehrwertsteuer seit der Erhöhung 2007). */
export function seedTaxRates(ctx: ServiceContext): number {
  if (ctx.tx.select({ id: taxRates.id }).from(taxRates).limit(1).get()) return 0;
  const nowIso = ctx.now().toISOString();
  const rows = [
    { code: 'reduced' as const, percentBp: 700, label: 'ermäßigt 7 %' },
    { code: 'standard' as const, percentBp: 1900, label: 'regulär 19 %' },
    { code: 'zero' as const, percentBp: 0, label: 'ohne Umsatzsteuer' },
  ];
  for (const r of rows) {
    const id = newId();
    ctx.tx.insert(taxRates).values({ id, ...r, validFrom: '2007-01-01', validTo: null, createdAt: nowIso, updatedAt: nowIso }).run();
    recordAudit(ctx, { entityType: 'tax_rate', entityId: id, action: 'create', after: { ...r, validFrom: '2007-01-01' } });
  }
  return rows.length;
}
