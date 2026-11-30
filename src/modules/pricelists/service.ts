import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/lib/audit';
import type { Tx } from '@/lib/db/client';
import { newId } from '@/lib/db/columns';
import { DomainError, NotFoundError, ValidationError } from '@/lib/errors';
import { applyBp, parseEuro, parsePercent } from '@/lib/money';
import { requireAuthenticated, requirePermission } from '@/lib/permissions/require';
import type { ServiceContext } from '@/lib/service/context';
import { addDaysTo, ALL_WEEKDAYS, daysBetween, daysInclusive, isDay, maxDay, minDay, rangesOverlapInclusive, weekdayBit } from '@/lib/time/days';
import { parseInput } from '@/lib/validation';
import { getCompanyUnchecked } from '@/modules/guests';
import { getCategoryUnchecked } from '@/modules/rooms';
import { PRICELISTS_PERMISSIONS } from './permissions';
import { FEE_RULES, PRICELIST_KINDS, pricelistPeriods, pricelists, type FeeRule, type PricelistPeriodRow, type PricelistRow } from './schema';

const actorId = (ctx: ServiceContext) => (ctx.actor.kind === 'user' ? ctx.actor.userId : null);
const stamp = (ctx: ServiceContext) => {
  const nowIso = ctx.now().toISOString();
  return { createdAt: nowIso, updatedAt: nowIso, createdBy: actorId(ctx), updatedBy: actorId(ctx) };
};

// ---------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------

export interface PricelistView extends PricelistRow {
  periods: PricelistPeriodRow[];
}

export function listPricelists(ctx: ServiceContext): PricelistRow[] {
  requireAuthenticated(ctx);
  const order: Record<PricelistRow['kind'], number> = { standard: 0, event: 1, company: 2 };
  return ctx.tx
    .select()
    .from(pricelists)
    .all()
    .sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name, 'de'));
}

export function getPricelistUnchecked(tx: Tx, id: string): PricelistRow {
  const row = tx.select().from(pricelists).where(eq(pricelists.id, id)).get();
  if (!row) throw new NotFoundError('pricelist');
  return row;
}

export function getPricelist(ctx: ServiceContext, id: string): PricelistView {
  requireAuthenticated(ctx);
  return { ...getPricelistUnchecked(ctx.tx, id), periods: periodsOf(ctx.tx, id) };
}

function periodsOf(tx: Tx, listId: string): PricelistPeriodRow[] {
  return tx.select().from(pricelistPeriods).where(eq(pricelistPeriods.pricelistId, listId)).orderBy(asc(pricelistPeriods.categoryId), asc(pricelistPeriods.from)).all();
}

export function hasActivePricelist(tx: Tx): boolean {
  return !!tx.select({ id: pricelists.id }).from(pricelists).where(eq(pricelists.active, true)).limit(1).get();
}

// ---------------------------------------------------------------------------
// Kopf der Preisliste
// ---------------------------------------------------------------------------

const optionalDay = z.union([z.literal(''), z.null(), z.string().refine(isDay)]).optional().transform((v) => v || null);
const optionalPercent = z.union([z.literal(''), z.null(), z.number(), z.string()]).optional().transform((v) => {
  if (v === '' || v === null || v === undefined) return null;
  return typeof v === 'number' ? v : parsePercent(v);
});
const optionalCount = z.union([z.literal(''), z.null(), z.coerce.number().int().min(0).max(365)]).optional().transform((v) => (v === '' || v === undefined ? null : v));

const headSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    kind: z.enum(PRICELIST_KINDS),
    companyId: z.union([z.literal(''), z.null(), z.string()]).optional().transform((v) => v || null),
    validFrom: z.string().refine(isDay),
    validTo: optionalDay,
    priority: z.coerce.number().int().min(0).max(1000),
    cancellationTerms: z.string().trim().max(2000).default(''),
    freeCancelDays: optionalCount,
    lateCancelRule: z.enum(FEE_RULES).default('none'),
    lateCancelPercent: optionalPercent,
    noshowRule: z.enum(FEE_RULES).default('none'),
    noshowPercent: optionalPercent,
    active: z.union([z.boolean(), z.enum(['on', 'true', 'false', '']).transform((v) => v === 'on' || v === 'true')]).default(true),
  })
  .superRefine((v, issue) => {
    if (v.validTo && v.validTo < v.validFrom) issue.addIssue({ code: 'custom', path: ['validTo'], message: 'range' });
    if (v.kind === 'company' && !v.companyId) issue.addIssue({ code: 'custom', path: ['companyId'], message: 'company' });
    if (v.lateCancelRule === 'percent' && (v.lateCancelPercent === null || v.lateCancelPercent <= 0 || v.lateCancelPercent > 10_000)) issue.addIssue({ code: 'custom', path: ['lateCancelPercent'], message: 'p' });
    if (v.noshowRule === 'percent' && (v.noshowPercent === null || v.noshowPercent <= 0 || v.noshowPercent > 10_000)) issue.addIssue({ code: 'custom', path: ['noshowPercent'], message: 'p' });
  })
  .transform(({ lateCancelPercent, noshowPercent, ...v }) => ({
    ...v,
    companyId: v.kind === 'company' ? v.companyId : null,
    lateCancelBp: v.lateCancelRule === 'percent' ? lateCancelPercent : null,
    noshowBp: v.noshowRule === 'percent' ? noshowPercent : null,
  }));

const headMessages = {
  name: 'errors.required',
  validFrom: 'errors.day',
  validTo: 'errors.validTo',
  priority: 'errors.priority',
  companyId: 'errors.companyRequired',
  freeCancelDays: 'errors.days',
  lateCancelPercent: 'errors.percent',
  noshowPercent: 'errors.percent',
} as const;

function headSnapshot(p: PricelistRow) {
  const { id: _i, createdAt: _c, updatedAt: _u, createdBy: _cb, updatedBy: _ub, ...rest } = p;
  return rest;
}

export function createPricelist(ctx: ServiceContext, input: Record<string, unknown>): PricelistRow {
  requirePermission(ctx, PRICELISTS_PERMISSIONS.write);
  const data = parseInput(headSchema, input, headMessages);
  if (data.companyId) getCompanyUnchecked(ctx.tx, data.companyId);
  const row: PricelistRow = { id: newId(), ...data, ...stamp(ctx) };
  ctx.tx.insert(pricelists).values(row).run();
  recordAudit(ctx, { entityType: 'pricelist', entityId: row.id, action: 'create', after: headSnapshot(row) });
  ctx.events.emit('pricelist.changed', { pricelistId: row.id });
  return row;
}

export function updatePricelist(ctx: ServiceContext, id: string, input: Record<string, unknown>): PricelistRow {
  requirePermission(ctx, PRICELISTS_PERMISSIONS.write);
  const before = getPricelistUnchecked(ctx.tx, id);
  const data = parseInput(headSchema, input, headMessages);
  if (data.companyId) getCompanyUnchecked(ctx.tx, data.companyId);
  ctx.tx.update(pricelists).set({ ...data, updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) }).where(eq(pricelists.id, id)).run();
  const after = getPricelistUnchecked(ctx.tx, id);
  if (JSON.stringify(headSnapshot(before)) !== JSON.stringify(headSnapshot(after))) {
    recordAudit(ctx, { entityType: 'pricelist', entityId: id, action: 'update', before: headSnapshot(before), after: headSnapshot(after) });
    ctx.events.emit('pricelist.changed', { pricelistId: id });
  }
  return after;
}

/** Kopie mit allen Perioden; die Kopie ist zunächst inaktiv, damit sie nicht sofort greift. */
export function copyPricelist(ctx: ServiceContext, id: string, name: string): PricelistRow {
  requirePermission(ctx, PRICELISTS_PERMISSIONS.write);
  const source = getPricelistUnchecked(ctx.tx, id);
  const trimmed = name.trim();
  if (!trimmed) throw new ValidationError({ name: 'errors.required' });
  const copy: PricelistRow = { ...source, id: newId(), name: trimmed.slice(0, 80), active: false, ...stamp(ctx) };
  ctx.tx.insert(pricelists).values(copy).run();
  const periods = periodsOf(ctx.tx, id);
  if (periods.length) ctx.tx.insert(pricelistPeriods).values(periods.map((p) => ({ ...p, id: newId(), pricelistId: copy.id, ...stamp(ctx) }))).run();
  recordAudit(ctx, { entityType: 'pricelist', entityId: copy.id, action: 'copy', after: { ...headSnapshot(copy), copiedFrom: id, periods: periods.length } });
  ctx.events.emit('pricelist.changed', { pricelistId: copy.id });
  return copy;
}

// ---------------------------------------------------------------------------
// Perioden
// ---------------------------------------------------------------------------

const periodSchema = z
  .object({
    categoryId: z.string().min(1),
    from: z.string().refine(isDay),
    to: z.string().refine(isDay),
    weekdays: z.coerce.number().int().min(1).max(ALL_WEEKDAYS),
    price: z.union([z.string(), z.number()]),
    minStay: z.union([z.literal(''), z.null(), z.coerce.number().int().min(1).max(60)]).optional().transform((v) => (v === '' || v === undefined ? null : v)),
  })
  .superRefine((v, issue) => {
    if (v.to < v.from) issue.addIssue({ code: 'custom', path: ['to'], message: 'range' });
    const cents = typeof v.price === 'number' ? v.price : parseEuro(v.price);
    if (cents === null || cents < 0) issue.addIssue({ code: 'custom', path: ['price'], message: 'price' });
  })
  .transform(({ price, ...v }) => ({ ...v, priceCents: typeof price === 'number' ? price : parseEuro(price)! }));

const periodMessages = { categoryId: 'errors.required', from: 'errors.day', to: 'errors.periodRange', weekdays: 'errors.weekdays', price: 'errors.amount', minStay: 'errors.minStay' } as const;

function periodSnapshot(p: Pick<PricelistPeriodRow, 'categoryId' | 'from' | 'to' | 'weekdays' | 'priceCents' | 'minStay'>) {
  return { categoryId: p.categoryId, from: p.from, to: p.to, weekdays: p.weekdays, priceCents: p.priceCents, minStay: p.minStay };
}

function overlapping(tx: Tx, listId: string, p: { categoryId: string; from: string; to: string; weekdays: number }, exceptId?: string): PricelistPeriodRow[] {
  return periodsOf(tx, listId).filter(
    (q) => q.id !== exceptId && q.categoryId === p.categoryId && (q.weekdays & p.weekdays) !== 0 && rangesOverlapInclusive(q.from, q.to, p.from, p.to),
  );
}

export function addPeriod(ctx: ServiceContext, listId: string, input: Record<string, unknown>): PricelistPeriodRow {
  requirePermission(ctx, PRICELISTS_PERMISSIONS.write);
  getPricelistUnchecked(ctx.tx, listId);
  const data = parseInput(periodSchema, input, periodMessages);
  getCategoryUnchecked(ctx.tx, data.categoryId);
  if (overlapping(ctx.tx, listId, data).length) throw new DomainError('errors.periodOverlap');
  const row: PricelistPeriodRow = { id: newId(), pricelistId: listId, ...data, ...stamp(ctx) };
  ctx.tx.insert(pricelistPeriods).values(row).run();
  recordAudit(ctx, { entityType: 'pricelist_period', entityId: row.id, action: 'create', after: { pricelistId: listId, ...periodSnapshot(row) } });
  ctx.events.emit('pricelist.changed', { pricelistId: listId });
  return row;
}

function getPeriodRow(tx: Tx, id: string): PricelistPeriodRow {
  const row = tx.select().from(pricelistPeriods).where(eq(pricelistPeriods.id, id)).get();
  if (!row) throw new NotFoundError('pricelist_period');
  return row;
}

export function updatePeriod(ctx: ServiceContext, id: string, input: Record<string, unknown>): PricelistPeriodRow {
  requirePermission(ctx, PRICELISTS_PERMISSIONS.write);
  const before = getPeriodRow(ctx.tx, id);
  const data = parseInput(periodSchema, input, periodMessages);
  getCategoryUnchecked(ctx.tx, data.categoryId);
  if (overlapping(ctx.tx, before.pricelistId, data, id).length) throw new DomainError('errors.periodOverlap');
  ctx.tx.update(pricelistPeriods).set({ ...data, updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) }).where(eq(pricelistPeriods.id, id)).run();
  const after = getPeriodRow(ctx.tx, id);
  recordAudit(ctx, { entityType: 'pricelist_period', entityId: id, action: 'update', before: periodSnapshot(before), after: periodSnapshot(after) });
  ctx.events.emit('pricelist.changed', { pricelistId: before.pricelistId });
  return after;
}

export function deletePeriod(ctx: ServiceContext, id: string): void {
  requirePermission(ctx, PRICELISTS_PERMISSIONS.write);
  const before = getPeriodRow(ctx.tx, id);
  ctx.tx.delete(pricelistPeriods).where(eq(pricelistPeriods.id, id)).run();
  recordAudit(ctx, { entityType: 'pricelist_period', entityId: id, action: 'delete', before: { pricelistId: before.pricelistId, ...periodSnapshot(before) } });
  ctx.events.emit('pricelist.changed', { pricelistId: before.pricelistId });
}

/**
 * Massenänderung: setzt für Zeitraum, Wochentage und Kategorien einen Preis. Bestehende
 * Perioden werden dafür passend geteilt (links, rechts, übrige Wochentage), nichts geht verloren.
 */
export function setPrices(
  ctx: ServiceContext,
  listId: string,
  input: { from: string; to: string; weekdays: number; categoryIds: string[]; price: string | number; minStay?: string | number | null },
): number {
  requirePermission(ctx, PRICELISTS_PERMISSIONS.write);
  getPricelistUnchecked(ctx.tx, listId);
  if (!input.categoryIds.length) throw new ValidationError({ categoryIds: 'errors.categoriesRequired' });
  let changed = 0;
  for (const categoryId of input.categoryIds) {
    const data = parseInput(periodSchema, { ...input, categoryId, minStay: input.minStay ?? '' }, periodMessages);
    getCategoryUnchecked(ctx.tx, categoryId);
    for (const old of overlapping(ctx.tx, listId, data)) {
      const pieces: { from: string; to: string; weekdays: number }[] = [];
      if (old.from < data.from) pieces.push({ from: old.from, to: addDaysTo(data.from, -1), weekdays: old.weekdays });
      if (old.to > data.to) pieces.push({ from: addDaysTo(data.to, 1), to: old.to, weekdays: old.weekdays });
      const remaining = old.weekdays & ~data.weekdays;
      if (remaining) pieces.push({ from: maxDay(old.from, data.from), to: minDay(old.to, data.to), weekdays: remaining });
      ctx.tx.delete(pricelistPeriods).where(eq(pricelistPeriods.id, old.id)).run();
      for (const piece of pieces) {
        ctx.tx.insert(pricelistPeriods).values({ id: newId(), pricelistId: listId, categoryId, priceCents: old.priceCents, minStay: old.minStay, ...piece, ...stamp(ctx) }).run();
      }
    }
    ctx.tx.insert(pricelistPeriods).values({ id: newId(), pricelistId: listId, ...data, ...stamp(ctx) }).run();
    changed++;
  }
  recordAudit(ctx, {
    entityType: 'pricelist',
    entityId: listId,
    action: 'set_prices',
    after: { from: input.from, to: input.to, weekdays: input.weekdays, categoryIds: input.categoryIds, price: input.price, minStay: input.minStay ?? null },
  });
  ctx.events.emit('pricelist.changed', { pricelistId: listId });
  return changed;
}

// ---------------------------------------------------------------------------
// Preisauflösung (D-060)
// ---------------------------------------------------------------------------

export interface NightPrice {
  date: string;
  priceCents: number | null;
  pricelistId: string | null;
}

export interface ResolveInput {
  categoryId: string;
  companyId: string | null;
  /** null = automatisch; sonst nur diese Liste */
  pricelistId: string | null;
  nights: string[];
}

const KIND_RANK: Record<PricelistRow['kind'], number> = { event: 3, company: 2, standard: 1 };

function applicableLists(tx: Tx, input: ResolveInput): PricelistRow[] {
  if (input.pricelistId) {
    const fixed = getPricelistUnchecked(tx, input.pricelistId);
    return [fixed];
  }
  return tx
    .select()
    .from(pricelists)
    .where(eq(pricelists.active, true))
    .all()
    .filter((l) => l.kind !== 'company' || (input.companyId !== null && l.companyId === input.companyId))
    .sort((a, b) => b.priority - a.priority || KIND_RANK[b.kind] - KIND_RANK[a.kind] || b.createdAt.localeCompare(a.createdAt));
}

/**
 * Preis je Nacht: höchste Priorität gewinnt → Liste gilt am Tag → Periode passt zu Datum,
 * Wochentag, Kategorie und Mindestaufenthalt. Kein Treffer: priceCents = null (Preis von Hand).
 */
export function resolveNightPrices(tx: Tx, input: ResolveInput): NightPrice[] {
  if (!input.nights.length) return [];
  const lists = applicableLists(tx, input);
  const periods = lists.length
    ? tx
        .select()
        .from(pricelistPeriods)
        .where(and(inArray(pricelistPeriods.pricelistId, lists.map((l) => l.id)), eq(pricelistPeriods.categoryId, input.categoryId)))
        .all()
    : [];
  const stayLength = input.nights.length;
  return input.nights.map((date) => {
    const bit = weekdayBit(date);
    for (const list of lists) {
      if (date < list.validFrom || (list.validTo && date > list.validTo)) continue;
      const period = periods.find(
        (p) => p.pricelistId === list.id && p.from <= date && p.to >= date && (p.weekdays & bit) !== 0 && (p.minStay === null || stayLength >= p.minStay),
      );
      if (period) return { date, priceCents: period.priceCents, pricelistId: list.id };
    }
    return { date, priceCents: null, pricelistId: null };
  });
}

/** Preise einer einzelnen Liste je Tag eines Monats (Kalenderansicht). */
export function calendarPrices(ctx: ServiceContext, listId: string, categoryId: string, month: string): NightPrice[] {
  requireAuthenticated(ctx);
  const first = `${month}-01`;
  const last = addDaysTo(addDaysTo(first, 32).slice(0, 8) + '01', -1);
  const days = daysInclusive(first, last);
  // Kalender zeigt die Liste unabhängig vom Mindestaufenthalt.
  const list = getPricelistUnchecked(ctx.tx, listId);
  const periods = periodsOf(ctx.tx, listId).filter((p) => p.categoryId === categoryId);
  return days.map((date) => {
    if (date < list.validFrom || (list.validTo && date > list.validTo)) return { date, priceCents: null, pricelistId: null };
    const p = periods.find((q) => q.from <= date && q.to >= date && (q.weekdays & weekdayBit(date)) !== 0);
    return { date, priceCents: p?.priceCents ?? null, pricelistId: p ? listId : null };
  });
}

// ---------------------------------------------------------------------------
// Storno- und No-Show-Gebühr (D-062)
// ---------------------------------------------------------------------------

export interface CancellationSnapshot {
  pricelistId: string | null;
  pricelistName: string | null;
  text: string;
  freeCancelDays: number | null;
  lateCancelRule: FeeRule;
  lateCancelBp: number | null;
  noshowRule: FeeRule;
  noshowBp: number | null;
}

export const NO_TERMS: CancellationSnapshot = {
  pricelistId: null,
  pricelistName: null,
  text: '',
  freeCancelDays: null,
  lateCancelRule: 'none',
  lateCancelBp: null,
  noshowRule: 'none',
  noshowBp: null,
};

export function cancellationSnapshot(tx: Tx, pricelistId: string | null): CancellationSnapshot {
  if (!pricelistId) return NO_TERMS;
  const l = getPricelistUnchecked(tx, pricelistId);
  return {
    pricelistId: l.id,
    pricelistName: l.name,
    text: l.cancellationTerms,
    freeCancelDays: l.freeCancelDays,
    lateCancelRule: l.lateCancelRule,
    lateCancelBp: l.lateCancelBp,
    noshowRule: l.noshowRule,
    noshowBp: l.noshowBp,
  };
}

export interface FeeBasis {
  arrival: string;
  /** Summe der Logispreise der ersten Nacht aller Zimmer */
  firstNightCents: number;
  /** Summe aller Logispreise */
  totalCents: number;
}

function feeFor(rule: FeeRule, bp: number | null, basis: FeeBasis): number {
  if (rule === 'first_night') return basis.firstNightCents;
  if (rule === 'percent') return applyBp(basis.totalCents, bp ?? 0);
  return 0;
}

/** Vorschlag der Stornogebühr am Stornotag (Hoteldatum). */
export function proposeCancellationFee(snapshot: CancellationSnapshot, basis: FeeBasis, cancelDay: string): number {
  const daysBefore = daysBetween(cancelDay, basis.arrival);
  if (snapshot.freeCancelDays !== null && daysBefore >= snapshot.freeCancelDays) return 0;
  return feeFor(snapshot.lateCancelRule, snapshot.lateCancelBp, basis);
}

export function proposeNoShowFee(snapshot: CancellationSnapshot, basis: FeeBasis): number {
  return feeFor(snapshot.noshowRule, snapshot.noshowBp, basis);
}
