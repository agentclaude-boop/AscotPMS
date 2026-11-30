import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/lib/audit';
import type { Tx } from '@/lib/db/client';
import { newId } from '@/lib/db/columns';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { requireAuthenticated, requirePermission } from '@/lib/permissions/require';
import type { ServiceContext } from '@/lib/service/context';
import { localDate } from '@/lib/time';
import { parseInput } from '@/lib/validation';
import { SETTINGS_PERMISSIONS } from './permissions';
import { numberRanges, type NumberRangeRow } from './schema';
import { readSetting, writeSetting } from './service';

export type NumberRangeKey = 'reservation';

/**
 * Format mit Platzhaltern: {YYYY}, {YY}, {n} oder {n:5} (mit Nullen auf 5 Stellen),
 * {type} (Kennbuchstabe, z. B. E/S/G bei Reservierungen).
 */
export function formatNumber(format: string, n: number, date: Date, vars: Record<string, string> = {}): string {
  const year = localDate(date).slice(0, 4);
  return format
    .replace(/\{YYYY\}/g, year)
    .replace(/\{YY\}/g, year.slice(2))
    .replace(/\{n(?::(\d+))?\}/g, (_, width: string | undefined) => (width ? String(n).padStart(Number(width), '0') : String(n)))
    .replace(/\{(\w+)\}/g, (match, name: string) => vars[name] ?? match);
}

export function listNumberRanges(ctx: ServiceContext): NumberRangeRow[] {
  requireAuthenticated(ctx);
  return ctx.tx.select().from(numberRanges).orderBy(asc(numberRanges.key)).all();
}

function getRange(tx: Tx, key: string): NumberRangeRow {
  const row = tx.select().from(numberRanges).where(eq(numberRanges.key, key)).get();
  if (!row) throw new NotFoundError('number_range');
  return row;
}

/**
 * Zieht die nächste Nummer. Läuft in der Transaktion des Vorgangs: wird er zurückgerollt,
 * ist auch die Nummer nicht verbraucht (lückenlos).
 */
export function drawNumber(ctx: ServiceContext, key: NumberRangeKey): number {
  const range = getRange(ctx.tx, key);
  const year = Number(localDate(ctx.now()).slice(0, 4));
  let next = range.nextNumber;
  if (range.yearReset && range.lastYear !== null && range.lastYear !== year) next = 1;
  ctx.tx
    .update(numberRanges)
    .set({ nextNumber: next + 1, lastYear: year, updatedAt: ctx.now().toISOString() })
    .where(eq(numberRanges.id, range.id))
    .run();
  return next;
}

const rangeUpdateSchema = z.object({
  format: z.string().trim().min(1).max(40).refine((f) => /\{n(:\d+)?\}/.test(f)),
  nextNumber: z.coerce.number().int().min(1).max(999_999_999),
});

/**
 * Format und nächste Nummer ändern (nur Admin). Die nächste Nummer darf nicht kleiner werden,
 * sonst entstünden doppelte Nummern.
 */
export function updateNumberRange(ctx: ServiceContext, key: string, input: Record<string, unknown>): NumberRangeRow {
  requirePermission(ctx, SETTINGS_PERMISSIONS.numberRanges);
  const before = getRange(ctx.tx, key);
  const data = parseInput(rangeUpdateSchema, input, { format: 'errors.numberFormat', nextNumber: 'errors.nextNumber' });
  if (data.nextNumber < before.nextNumber) throw new ValidationError({ nextNumber: 'errors.nextNumberLower' });
  if (data.format === before.format && data.nextNumber === before.nextNumber) return before;
  const nowIso = ctx.now().toISOString();
  ctx.tx
    .update(numberRanges)
    .set({ ...data, updatedAt: nowIso, updatedBy: ctx.actor.kind === 'user' ? ctx.actor.userId : null })
    .where(eq(numberRanges.id, before.id))
    .run();
  recordAudit(ctx, {
    entityType: 'number_range',
    entityId: key,
    action: 'update',
    before: { format: before.format, nextNumber: before.nextNumber },
    after: data,
  });
  ctx.events.emit('settings.changed', { key: `number_range.${key}` });
  return getRange(ctx.tx, key);
}

// ---------------------------------------------------------------------------
// Kennbuchstaben der Reservierungsarten (D-070)
// ---------------------------------------------------------------------------

export const RESERVATION_CODES_KEY = 'reservations.type_letters';
export type ReservationKind = 'single' | 'multi' | 'group';
export type ReservationLetters = Record<ReservationKind, string>;
export const DEFAULT_RESERVATION_LETTERS: ReservationLetters = { single: 'E', multi: 'S', group: 'G' };

export function readReservationLetters(tx: Tx): ReservationLetters {
  return { ...DEFAULT_RESERVATION_LETTERS, ...readSetting<ReservationLetters>(tx, RESERVATION_CODES_KEY) };
}

const lettersSchema = z.object({
  single: z.string().trim().regex(/^[A-Za-z]{1,3}$/),
  multi: z.string().trim().regex(/^[A-Za-z]{1,3}$/),
  group: z.string().trim().regex(/^[A-Za-z]{1,3}$/),
});

export function updateReservationLetters(ctx: ServiceContext, input: Record<string, unknown>): ReservationLetters {
  requirePermission(ctx, SETTINGS_PERMISSIONS.numberRanges);
  const data = parseInput(lettersSchema, input, { single: 'errors.letters', multi: 'errors.letters', group: 'errors.letters' });
  const upper = { single: data.single.toUpperCase(), multi: data.multi.toUpperCase(), group: data.group.toUpperCase() };
  if (new Set(Object.values(upper)).size !== 3) throw new ValidationError({ multi: 'errors.lettersDistinct' });
  writeSetting(ctx, RESERVATION_CODES_KEY, upper);
  return upper;
}

/** Anzeige einer Reservierungsnummer, z. B. „E-17“. */
export function reservationCode(tx: Tx, kind: ReservationKind, n: number): string {
  const range = getRange(tx, 'reservation');
  return formatNumber(range.format, n, new Date(), { type: readReservationLetters(tx)[kind] });
}

/** Für Listen: einmal lesen, viele Nummern formatieren. */
export function reservationCodeFormatter(tx: Tx): (kind: ReservationKind, n: number) => string {
  const range = getRange(tx, 'reservation');
  const letters = readReservationLetters(tx);
  const now = new Date();
  return (kind, n) => formatNumber(range.format, n, now, { type: letters[kind] });
}

/** „E-17“, „e17“, „17“ → 17. */
export function parseReservationNumber(input: string): number | null {
  const m = /^\s*[A-Za-z]{0,3}\s*-?\s*0*(\d{1,9})\s*$/.exec(input);
  return m ? Number(m[1]) : null;
}

export function seedNumberRanges(ctx: ServiceContext): number {
  if (ctx.tx.select({ id: numberRanges.id }).from(numberRanges).where(eq(numberRanges.key, 'reservation')).get()) return 0;
  const nowIso = ctx.now().toISOString();
  const row = { id: newId(), key: 'reservation', format: '{type}-{n}', nextNumber: 1, yearReset: false, lastYear: null, createdAt: nowIso, updatedAt: nowIso };
  ctx.tx.insert(numberRanges).values(row).run();
  recordAudit(ctx, { entityType: 'number_range', entityId: 'reservation', action: 'create', after: { format: row.format, nextNumber: 1 } });
  return 1;
}
