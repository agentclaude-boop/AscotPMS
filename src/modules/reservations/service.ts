import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/lib/audit';
import type { Tx } from '@/lib/db/client';
import { newId } from '@/lib/db/columns';
import { DomainError, NotFoundError, ValidationError } from '@/lib/errors';
import type { MessageKey } from '@/lib/i18n';
import { requireAuthenticated, requirePermission } from '@/lib/permissions/require';
import type { ServiceContext } from '@/lib/service/context';
import { addDaysTo, daysBetween, isDay, nightsOf } from '@/lib/time/days';
import { parseInput } from '@/lib/validation';
import { createGuest, getCompanyUnchecked, getGuestUnchecked } from '@/modules/guests';
import {
  cancellationSnapshot,
  getPricelistUnchecked,
  NO_TERMS,
  proposeCancellationFee,
  proposeNoShowFee,
  resolveNightPrices,
  type CancellationSnapshot,
} from '@/modules/pricelists';
import { getCategoryUnchecked, getRoom, listRoomsUnchecked, occupyStay, oosBlocksFor, releaseStay } from '@/modules/rooms';
import { drawNumber, readHotelDate, reservationCode } from '@/modules/settings';
import { RESERVATIONS_PERMISSIONS } from './permissions';
import {
  EDITABLE_STATUSES,
  OCCUPYING_STATUSES,
  RESERVATION_SOURCES,
  reservations,
  stayNightPrices,
  stays,
  type ReservationRow,
  type ReservationStatus,
  type StayNightPriceRow,
  type StayRow,
} from './schema';

const actorId = (ctx: ServiceContext) => (ctx.actor.kind === 'user' ? ctx.actor.userId : null);
const stamp = (ctx: ServiceContext) => {
  const nowIso = ctx.now().toISOString();
  return { createdAt: nowIso, updatedAt: nowIso, createdBy: actorId(ctx), updatedBy: actorId(ctx) };
};

export const MAX_NIGHTS = 365;
export const DEFAULT_OPTION_DAYS = 7;

/** Hinweise, die die Buchung nicht verhindern, aber angezeigt werden. */
export type ReservationWarning =
  | { kind: 'oos'; room: string; reason: string; from: string; to: string }
  | { kind: 'no_price'; dates: string[] }
  | { kind: 'guest_blocked'; reason: string };

export interface ReservationResult {
  reservation: ReservationRow;
  code: string;
  warnings: ReservationWarning[];
}

// ---------------------------------------------------------------------------
// Laden
// ---------------------------------------------------------------------------

export function getReservationRow(tx: Tx, id: string): ReservationRow {
  const r = tx.select().from(reservations).where(eq(reservations.id, id)).get();
  if (!r) throw new NotFoundError('reservation');
  return r;
}

export function getStayRow(tx: Tx, id: string): StayRow {
  const s = tx.select().from(stays).where(eq(stays.id, id)).get();
  if (!s) throw new NotFoundError('stay');
  return s;
}

export function staysOf(tx: Tx, reservationId: string): StayRow[] {
  return tx.select().from(stays).where(eq(stays.reservationId, reservationId)).orderBy(asc(stays.arrival), asc(stays.createdAt)).all();
}

export function nightPricesOf(tx: Tx, stayIds: string[]): StayNightPriceRow[] {
  if (!stayIds.length) return [];
  return tx.select().from(stayNightPrices).where(inArray(stayNightPrices.stayId, stayIds)).orderBy(asc(stayNightPrices.date)).all();
}

function activeStays(list: StayRow[]): StayRow[] {
  return list.filter((s) => s.status !== 'cancelled' && s.status !== 'no_show');
}

// ---------------------------------------------------------------------------
// Eingaben
// ---------------------------------------------------------------------------

const optionalId = z.union([z.literal(''), z.null(), z.string()]).optional().transform((v) => v || null);
const count = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

const stayInputSchema = z
  .object({
    roomId: optionalId,
    categoryId: z.string().min(1),
    arrival: z.string().refine(isDay),
    departure: z.string().refine(isDay),
    adults: count(1, 10),
    children: count(0, 10).default(0),
    breakfastCount: count(0, 20).default(0),
    notes: z.string().trim().max(1000).default(''),
    prices: z.array(z.object({ date: z.string().refine(isDay), priceCents: z.number().int().min(0).nullable() })).default([]),
  })
  .superRefine((v, issue) => {
    if (v.departure <= v.arrival) issue.addIssue({ code: 'custom', path: ['departure'], message: 'range' });
    else if (daysBetween(v.arrival, v.departure) > MAX_NIGHTS) issue.addIssue({ code: 'custom', path: ['departure'], message: 'long' });
    if (v.breakfastCount > v.adults + v.children) issue.addIssue({ code: 'custom', path: ['breakfastCount'], message: 'bf' });
  });

export type StayInput = z.input<typeof stayInputSchema>;

const stayMessages: Partial<Record<string, MessageKey>> = {
  categoryId: 'errors.required',
  arrival: 'errors.day',
  departure: 'errors.departure',
  adults: 'errors.adults',
  children: 'errors.children',
  breakfastCount: 'errors.breakfastCount',
};

const headerSchema = z.object({
  companyId: optionalId,
  source: z.enum(RESERVATION_SOURCES).default('phone'),
  externalRef: z.string().trim().max(60).default(''),
  pricelistId: optionalId,
  notes: z.string().trim().max(2000).default(''),
  specialRequests: z.string().trim().max(2000).default(''),
  depositCents: z.coerce.number().int().min(0).default(0),
  depositDue: z.union([z.literal(''), z.null(), z.string().refine(isDay)]).optional().transform((v) => v || null),
});

const createSchema = headerSchema.extend({
  guestId: optionalId,
  newGuest: z.record(z.string(), z.unknown()).optional(),
  status: z.enum(['inquiry', 'option', 'confirmed']).default('confirmed'),
  optionExpires: z.union([z.literal(''), z.null(), z.string().refine(isDay)]).optional().transform((v) => v || null),
  stays: z.array(z.unknown()).min(1),
});

export type CreateReservationInput = z.input<typeof createSchema>;

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

function code(tx: Tx, r: Pick<ReservationRow, 'kind' | 'number'>): string {
  return reservationCode(tx, r.kind, r.number);
}

function roomNumber(ctx: ServiceContext, roomId: string | null): string | null {
  return roomId ? getRoom(ctx, roomId).number : null;
}

function occupies(status: ReservationStatus): boolean {
  return OCCUPYING_STATUSES.includes(status);
}

function assertEditable(r: Pick<ReservationRow, 'status'>): void {
  if (!EDITABLE_STATUSES.includes(r.status)) throw new DomainError('errors.reservationNotEditable');
}

function warningsForStay(ctx: ServiceContext, stay: Pick<StayRow, 'roomId' | 'arrival' | 'departure'>, prices: { date: string; priceCents: number | null }[]): ReservationWarning[] {
  const warnings: ReservationWarning[] = [];
  if (stay.roomId) {
    const room = roomNumber(ctx, stay.roomId)!;
    for (const b of oosBlocksFor(ctx.tx, stay.roomId, nightsOf(stay.arrival, stay.departure))) {
      warnings.push({ kind: 'oos', room, reason: b.reason, from: b.from, to: b.to });
    }
  }
  const missing = prices.filter((p) => p.priceCents === null).map((p) => p.date);
  if (missing.length) warnings.push({ kind: 'no_price', dates: missing });
  return warnings;
}

/**
 * Preise je Nacht schreiben. Bestehende Nächte mit Quelle „von Hand“ bleiben (D-061), außer
 * keepManual = false. Übergebene Preise gelten als „von Hand“.
 */
function writeNightPrices(
  ctx: ServiceContext,
  stay: StayRow,
  reservation: Pick<ReservationRow, 'companyId' | 'pricelistId'>,
  options: { overrides?: { date: string; priceCents: number | null }[]; keepManual?: boolean } = {},
): StayNightPriceRow[] {
  const nights = nightsOf(stay.arrival, stay.departure);
  const existing = nightPricesOf(ctx.tx, [stay.id]);
  const resolved = resolveNightPrices(ctx.tx, { categoryId: stay.categoryId, companyId: reservation.companyId, pricelistId: reservation.pricelistId, nights });
  const overrides = new Map((options.overrides ?? []).map((o) => [o.date, o.priceCents]));
  ctx.tx.delete(stayNightPrices).where(eq(stayNightPrices.stayId, stay.id)).run();
  const rows: StayNightPriceRow[] = nights.map((date, i) => {
    const old = existing.find((e) => e.date === date);
    if (overrides.has(date)) {
      return { id: newId(), stayId: stay.id, date, priceCents: overrides.get(date) ?? null, source: 'manual', pricelistId: null, note: '', ...stamp(ctx) };
    }
    if (old && old.source !== 'pricelist' && (options.keepManual ?? true)) {
      return { ...old, id: newId(), ...stamp(ctx) };
    }
    const r = resolved[i]!;
    return { id: newId(), stayId: stay.id, date, priceCents: r.priceCents, source: 'pricelist', pricelistId: r.pricelistId, note: '', ...stamp(ctx) };
  });
  if (rows.length) ctx.tx.insert(stayNightPrices).values(rows).run();
  return rows;
}

function occupyIfNeeded(ctx: ServiceContext, stay: StayRow): void {
  if (occupies(stay.status)) occupyStay(ctx, { stayId: stay.id, roomId: stay.roomId, nights: nightsOf(stay.arrival, stay.departure) });
}

/** Spanne, Personen und Art (E/S) der Reservierung aus den Aufenthalten nachführen. */
function syncReservation(ctx: ServiceContext, reservationId: string): ReservationRow {
  const r = getReservationRow(ctx.tx, reservationId);
  const list = staysOf(ctx.tx, reservationId);
  const active = activeStays(list);
  const basis = active.length ? active : list;
  const arrival = basis.map((s) => s.arrival).sort()[0]!;
  const departure = basis.map((s) => s.departure).sort().at(-1)!;
  const kind = r.kind === 'group' ? 'group' : active.length > 1 ? 'multi' : 'single';
  ctx.tx
    .update(reservations)
    .set({
      arrival,
      departure,
      kind,
      adults: basis.reduce((n, s) => n + s.adults, 0),
      children: basis.reduce((n, s) => n + s.children, 0),
      updatedAt: ctx.now().toISOString(),
      updatedBy: actorId(ctx),
    })
    .where(eq(reservations.id, reservationId))
    .run();
  return getReservationRow(ctx.tx, reservationId);
}

function staySnapshot(ctx: ServiceContext, s: StayRow) {
  return { room: roomNumber(ctx, s.roomId), categoryId: s.categoryId, arrival: s.arrival, departure: s.departure, adults: s.adults, children: s.children, breakfastCount: s.breakfastCount, status: s.status, notes: s.notes };
}

function reservationSnapshot(ctx: ServiceContext, r: ReservationRow) {
  return {
    code: code(ctx.tx, r),
    status: r.status,
    guestId: r.guestId,
    companyId: r.companyId,
    source: r.source,
    externalRef: r.externalRef,
    optionExpires: r.optionExpires,
    arrival: r.arrival,
    departure: r.departure,
    pricelistId: r.pricelistId,
    notes: r.notes,
    specialRequests: r.specialRequests,
    depositCents: r.depositCents,
    depositDue: r.depositDue,
    cancelReason: r.cancelReason,
    cancellationFeeCents: r.cancellationFeeCents,
    noshowFeeCents: r.noshowFeeCents,
  };
}

function setStatus(ctx: ServiceContext, r: ReservationRow, status: ReservationStatus, extra: Partial<ReservationRow> = {}): void {
  const nowIso = ctx.now().toISOString();
  ctx.tx.update(reservations).set({ status, ...extra, updatedAt: nowIso, updatedBy: actorId(ctx) }).where(eq(reservations.id, r.id)).run();
  for (const s of activeStays(staysOf(ctx.tx, r.id))) {
    ctx.tx.update(stays).set({ status, updatedAt: nowIso, updatedBy: actorId(ctx) }).where(eq(stays.id, s.id)).run();
  }
}

// ---------------------------------------------------------------------------
// Anlegen
// ---------------------------------------------------------------------------

export function createReservation(ctx: ServiceContext, input: CreateReservationInput): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const head = parseInput(createSchema, input, { depositDue: 'errors.day', optionExpires: 'errors.day', depositCents: 'errors.amount' });
  const stayInputs = head.stays.map((s) => parseInput(stayInputSchema, s, stayMessages));
  const hotelDate = readHotelDate(ctx.tx);
  for (const s of stayInputs) {
    if (s.arrival < hotelDate) throw new ValidationError({ arrival: 'errors.arrivalInPast' });
    getCategoryUnchecked(ctx.tx, s.categoryId);
  }

  // Gast: vorhanden oder neu (Schnellanlage)
  let guestId = head.guestId;
  if (!guestId && head.newGuest) guestId = createGuest(ctx, head.newGuest).id;
  if (!guestId) throw new ValidationError({ guestId: 'errors.guestRequired' });
  const guest = getGuestUnchecked(ctx.tx, guestId);
  const warnings: ReservationWarning[] = [];
  if (guest.blocked) warnings.push({ kind: 'guest_blocked', reason: guest.blockedReason });

  const companyId = input.companyId === undefined ? guest.companyId : head.companyId;
  if (companyId) getCompanyUnchecked(ctx.tx, companyId);
  if (head.pricelistId) getPricelistUnchecked(ctx.tx, head.pricelistId);

  let optionExpires: string | null = null;
  if (head.status === 'option') {
    optionExpires = head.optionExpires ?? addDaysTo(hotelDate, DEFAULT_OPTION_DAYS);
    if (optionExpires < hotelDate) throw new ValidationError({ optionExpires: 'errors.optionInPast' });
  }

  const reservation: ReservationRow = {
    id: newId(),
    number: drawNumber(ctx, 'reservation'),
    kind: stayInputs.length > 1 ? 'multi' : 'single',
    status: head.status,
    guestId,
    companyId,
    source: head.source,
    externalRef: head.externalRef,
    optionExpires,
    arrival: stayInputs.map((s) => s.arrival).sort()[0]!,
    departure: stayInputs.map((s) => s.departure).sort().at(-1)!,
    adults: stayInputs.reduce((n, s) => n + s.adults, 0),
    children: stayInputs.reduce((n, s) => n + s.children, 0),
    notes: head.notes,
    specialRequests: head.specialRequests,
    depositCents: head.depositCents,
    depositDue: head.depositDue,
    pricelistId: head.pricelistId,
    cancellationSnapshot: NO_TERMS,
    cancelReason: '',
    cancelledAt: null,
    cancellationFeeCents: null,
    noshowFeeCents: null,
    createdFromOfferId: null,
    legacyId: null,
    ...stamp(ctx),
  };
  ctx.tx.insert(reservations).values(reservation).run();

  const created: { stay: StayRow; prices: StayNightPriceRow[] }[] = [];
  for (const s of stayInputs) {
    const stay: StayRow = {
      id: newId(),
      reservationId: reservation.id,
      roomId: s.roomId,
      categoryId: s.categoryId,
      arrival: s.arrival,
      departure: s.departure,
      adults: s.adults,
      children: s.children,
      guestIds: [guestId],
      status: head.status,
      breakfastCount: s.breakfastCount,
      notes: s.notes,
      ...stamp(ctx),
    };
    ctx.tx.insert(stays).values(stay).run();
    occupyIfNeeded(ctx, stay);
    const prices = writeNightPrices(ctx, stay, reservation, { overrides: s.prices });
    created.push({ stay, prices });
    warnings.push(...warningsForStay(ctx, stay, prices));
  }

  // Stornobedingungen als Snapshot: fest gewählte Liste, sonst die Liste der ersten Nacht.
  const firstList = head.pricelistId ?? created[0]?.prices[0]?.pricelistId ?? null;
  const snapshot = cancellationSnapshot(ctx.tx, firstList);
  ctx.tx.update(reservations).set({ cancellationSnapshot: snapshot }).where(eq(reservations.id, reservation.id)).run();

  const saved = getReservationRow(ctx.tx, reservation.id);
  recordAudit(ctx, {
    entityType: 'reservation',
    entityId: saved.id,
    action: 'create',
    after: { ...reservationSnapshot(ctx, saved), stays: created.map(({ stay, prices }) => ({ ...staySnapshot(ctx, stay), totalCents: sum(prices) })) },
  });
  ctx.events.emit('reservation.created', { reservationId: saved.id });
  return { reservation: saved, code: code(ctx.tx, saved), warnings };
}

function sum(prices: { priceCents: number | null }[]): number {
  return prices.reduce((n, p) => n + (p.priceCents ?? 0), 0);
}

// ---------------------------------------------------------------------------
// Kopf ändern
// ---------------------------------------------------------------------------

export function updateReservation(ctx: ServiceContext, id: string, input: Record<string, unknown>): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const before = getReservationRow(ctx.tx, id);
  if (before.status === 'cancelled' || before.status === 'no_show' || before.status === 'checked_out') throw new DomainError('errors.reservationNotEditable');
  const data = parseInput(headerSchema.extend({ guestId: z.string().min(1) }), { guestId: before.guestId, ...input }, { depositDue: 'errors.day', depositCents: 'errors.amount' });
  getGuestUnchecked(ctx.tx, data.guestId);
  if (data.companyId) getCompanyUnchecked(ctx.tx, data.companyId);
  if (data.pricelistId) getPricelistUnchecked(ctx.tx, data.pricelistId);
  ctx.tx.update(reservations).set({ ...data, updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) }).where(eq(reservations.id, id)).run();
  const after = getReservationRow(ctx.tx, id);
  const b = reservationSnapshot(ctx, before);
  const a = reservationSnapshot(ctx, after);
  if (JSON.stringify(b) !== JSON.stringify(a)) {
    recordAudit(ctx, { entityType: 'reservation', entityId: id, action: 'update', before: b, after: a });
    ctx.events.emit('reservation.changed', { reservationId: id, action: 'update' });
  }
  return { reservation: after, code: code(ctx.tx, after), warnings: [] };
}

// ---------------------------------------------------------------------------
// Aufenthalt ändern, verschieben, verlängern, zuteilen
// ---------------------------------------------------------------------------

export interface StayChange {
  roomId?: string | null;
  categoryId?: string;
  arrival?: string;
  departure?: string;
  adults?: number | string;
  children?: number | string;
  breakfastCount?: number | string;
  notes?: string;
}

/**
 * Ändert einen Aufenthalt in einer Transaktion: Belegung freigeben, neu belegen (wirft bei
 * Konflikt, dann bleibt alles unverändert), Preise neuer Nächte aus der Preisliste.
 */
export function updateStay(ctx: ServiceContext, stayId: string, change: StayChange, action = 'update_stay'): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const before = getStayRow(ctx.tx, stayId);
  const reservation = getReservationRow(ctx.tx, before.reservationId);
  assertEditable(reservation);
  if (!EDITABLE_STATUSES.includes(before.status)) throw new DomainError('errors.reservationNotEditable');
  const merged = parseInput(
    stayInputSchema,
    {
      roomId: change.roomId === undefined ? before.roomId : change.roomId,
      categoryId: change.categoryId ?? before.categoryId,
      arrival: change.arrival ?? before.arrival,
      departure: change.departure ?? before.departure,
      adults: change.adults ?? before.adults,
      children: change.children ?? before.children,
      breakfastCount: change.breakfastCount ?? before.breakfastCount,
      notes: change.notes ?? before.notes,
    },
    stayMessages,
  );
  const hotelDate = readHotelDate(ctx.tx);
  if (merged.arrival !== before.arrival && merged.arrival < hotelDate) throw new ValidationError({ arrival: 'errors.arrivalInPast' });
  getCategoryUnchecked(ctx.tx, merged.categoryId);

  const next: StayRow = {
    ...before,
    roomId: merged.roomId,
    categoryId: merged.categoryId,
    arrival: merged.arrival,
    departure: merged.departure,
    adults: merged.adults,
    children: merged.children,
    breakfastCount: merged.breakfastCount,
    notes: merged.notes,
    updatedAt: ctx.now().toISOString(),
    updatedBy: actorId(ctx),
  };
  ctx.tx.update(stays).set(next).where(eq(stays.id, stayId)).run();
  const occupancyChanged = next.roomId !== before.roomId || next.arrival !== before.arrival || next.departure !== before.departure;
  if (occupancyChanged && occupies(next.status)) {
    releaseStay(ctx, stayId);
    occupyIfNeeded(ctx, next);
  }
  const priceRelevant = occupancyChanged || next.categoryId !== before.categoryId;
  const prices = priceRelevant ? writeNightPrices(ctx, next, reservation) : nightPricesOf(ctx.tx, [stayId]);
  const saved = syncReservation(ctx, reservation.id);
  const b = staySnapshot(ctx, before);
  const a = staySnapshot(ctx, next);
  if (JSON.stringify(b) !== JSON.stringify(a)) {
    recordAudit(ctx, { entityType: 'stay', entityId: stayId, action, before: { ...b, reservation: code(ctx.tx, saved) }, after: { ...a, reservation: code(ctx.tx, saved) } });
    ctx.events.emit('reservation.changed', { reservationId: reservation.id, action });
  }
  return { reservation: saved, code: code(ctx.tx, saved), warnings: warningsForStay(ctx, next, prices) };
}

/** Per Maus verschieben: anderes Zimmer und/oder anderer Anreisetag, gleiche Länge. */
export function moveStay(ctx: ServiceContext, stayId: string, target: { roomId: string | null; arrival: string }): ReservationResult {
  const stay = getStayRow(ctx.tx, stayId);
  const length = daysBetween(stay.arrival, stay.departure);
  return updateStay(ctx, stayId, { roomId: target.roomId, arrival: target.arrival, departure: addDaysTo(target.arrival, length) }, 'move_stay');
}

/** Am Rand ziehen: verlängern oder verkürzen. */
export function resizeStay(ctx: ServiceContext, stayId: string, range: { arrival: string; departure: string }): ReservationResult {
  return updateStay(ctx, stayId, range, 'resize_stay');
}

/** Weiteres Zimmer zur Reservierung (aus E wird S). */
export function addStay(ctx: ServiceContext, reservationId: string, input: StayInput): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const reservation = getReservationRow(ctx.tx, reservationId);
  assertEditable(reservation);
  const s = parseInput(stayInputSchema, input, stayMessages);
  if (s.arrival < readHotelDate(ctx.tx)) throw new ValidationError({ arrival: 'errors.arrivalInPast' });
  getCategoryUnchecked(ctx.tx, s.categoryId);
  const stay: StayRow = {
    id: newId(),
    reservationId,
    roomId: s.roomId,
    categoryId: s.categoryId,
    arrival: s.arrival,
    departure: s.departure,
    adults: s.adults,
    children: s.children,
    guestIds: [reservation.guestId],
    status: reservation.status,
    breakfastCount: s.breakfastCount,
    notes: s.notes,
    ...stamp(ctx),
  };
  ctx.tx.insert(stays).values(stay).run();
  occupyIfNeeded(ctx, stay);
  const prices = writeNightPrices(ctx, stay, reservation, { overrides: s.prices });
  const saved = syncReservation(ctx, reservationId);
  recordAudit(ctx, { entityType: 'stay', entityId: stay.id, action: 'add_stay', after: { ...staySnapshot(ctx, stay), reservation: code(ctx.tx, saved), totalCents: sum(prices) } });
  ctx.events.emit('reservation.changed', { reservationId, action: 'add_stay' });
  return { reservation: saved, code: code(ctx.tx, saved), warnings: warningsForStay(ctx, stay, prices) };
}

/** Ein Zimmer aus einer Sammelreservierung stornieren. Das letzte Zimmer: ganze Reservierung stornieren. */
export function cancelStay(ctx: ServiceContext, stayId: string): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const stay = getStayRow(ctx.tx, stayId);
  const reservation = getReservationRow(ctx.tx, stay.reservationId);
  assertEditable(reservation);
  if (activeStays(staysOf(ctx.tx, reservation.id)).length <= 1) throw new DomainError('errors.lastStay');
  releaseStay(ctx, stayId);
  ctx.tx.update(stays).set({ status: 'cancelled', updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) }).where(eq(stays.id, stayId)).run();
  const saved = syncReservation(ctx, reservation.id);
  recordAudit(ctx, { entityType: 'stay', entityId: stayId, action: 'cancel_stay', before: staySnapshot(ctx, stay), after: { ...staySnapshot(ctx, getStayRow(ctx.tx, stayId)), reservation: code(ctx.tx, saved) } });
  ctx.events.emit('reservation.changed', { reservationId: reservation.id, action: 'cancel_stay' });
  return { reservation: saved, code: code(ctx.tx, saved), warnings: [] };
}

// ---------------------------------------------------------------------------
// Preise
// ---------------------------------------------------------------------------

/** Preise einzelner Nächte von Hand setzen (Quelle „von Hand“). */
export function setNightPrices(ctx: ServiceContext, stayId: string, prices: { date: string; priceCents: number | null }[]): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const stay = getStayRow(ctx.tx, stayId);
  const reservation = getReservationRow(ctx.tx, stay.reservationId);
  assertEditable(reservation);
  const nights = new Set(nightsOf(stay.arrival, stay.departure));
  for (const p of prices) {
    if (!nights.has(p.date)) throw new ValidationError({ prices: 'errors.priceDate' });
    if (p.priceCents !== null && (!Number.isInteger(p.priceCents) || p.priceCents < 0)) throw new ValidationError({ prices: 'errors.amount' });
  }
  const before = nightPricesOf(ctx.tx, [stayId]);
  const after = writeNightPrices(ctx, stay, reservation, { overrides: prices });
  recordAudit(ctx, {
    entityType: 'stay',
    entityId: stayId,
    action: 'set_prices',
    before: Object.fromEntries(before.map((p) => [p.date, p.priceCents])),
    after: Object.fromEntries(after.map((p) => [p.date, p.priceCents])),
  });
  ctx.events.emit('reservation.changed', { reservationId: reservation.id, action: 'set_prices' });
  return { reservation, code: code(ctx.tx, reservation), warnings: warningsForStay(ctx, stay, after) };
}

/** Alle Nächte neu aus der Preisliste, auch von Hand gesetzte (Rückfrage in der Oberfläche). */
export function recalculatePrices(ctx: ServiceContext, reservationId: string): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const reservation = getReservationRow(ctx.tx, reservationId);
  assertEditable(reservation);
  const warnings: ReservationWarning[] = [];
  const before: Record<string, Record<string, number | null>> = {};
  const after: Record<string, Record<string, number | null>> = {};
  for (const stay of activeStays(staysOf(ctx.tx, reservationId))) {
    before[stay.id] = Object.fromEntries(nightPricesOf(ctx.tx, [stay.id]).map((p) => [p.date, p.priceCents]));
    const rows = writeNightPrices(ctx, stay, reservation, { keepManual: false });
    after[stay.id] = Object.fromEntries(rows.map((p) => [p.date, p.priceCents]));
    warnings.push(...warningsForStay(ctx, stay, rows));
  }
  recordAudit(ctx, { entityType: 'reservation', entityId: reservationId, action: 'recalculate_prices', before, after });
  ctx.events.emit('reservation.changed', { reservationId, action: 'recalculate_prices' });
  return { reservation, code: code(ctx.tx, reservation), warnings };
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

function changeStatus(ctx: ServiceContext, id: string, to: ReservationStatus, extra: Partial<ReservationRow>, action: string): ReservationResult {
  const before = getReservationRow(ctx.tx, id);
  const wasOccupying = occupies(before.status);
  // Aufenthalte vor dem Wechsel lesen: danach zählen stornierte nicht mehr als aktiv.
  const list = activeStays(staysOf(ctx.tx, id));
  setStatus(ctx, before, to, extra);
  if (wasOccupying && !occupies(to)) for (const s of list) releaseStay(ctx, s.id);
  if (!wasOccupying && occupies(to)) for (const s of list) occupyIfNeeded(ctx, { ...s, status: to });
  const after = getReservationRow(ctx.tx, id);
  recordAudit(ctx, { entityType: 'reservation', entityId: id, action, before: reservationSnapshot(ctx, before), after: reservationSnapshot(ctx, after) });
  if (to === 'cancelled') ctx.events.emit('reservation.cancelled', { reservationId: id });
  else ctx.events.emit('reservation.changed', { reservationId: id, action });
  return { reservation: after, code: code(ctx.tx, after), warnings: [] };
}

/** Anfrage oder Option → bestätigt. Eine Anfrage belegt dabei erstmals Zimmer (kann scheitern). */
export function confirmReservation(ctx: ServiceContext, id: string): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const r = getReservationRow(ctx.tx, id);
  if (r.status !== 'inquiry' && r.status !== 'option') throw new DomainError('errors.statusTransition', { from: r.status, to: 'confirmed' });
  return changeStatus(ctx, id, 'confirmed', { optionExpires: null }, 'confirm');
}

/** Anfrage → Option oder Option verlängern. */
export function setOption(ctx: ServiceContext, id: string, expires: string): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const r = getReservationRow(ctx.tx, id);
  if (r.status !== 'inquiry' && r.status !== 'option') throw new DomainError('errors.statusTransition', { from: r.status, to: 'option' });
  if (!isDay(expires)) throw new ValidationError({ optionExpires: 'errors.day' });
  if (expires < readHotelDate(ctx.tx)) throw new ValidationError({ optionExpires: 'errors.optionInPast' });
  return changeStatus(ctx, id, 'option', { optionExpires: expires }, r.status === 'option' ? 'extend_option' : 'set_option');
}

function feeBasis(tx: Tx, r: ReservationRow) {
  const list = activeStays(staysOf(tx, r.id));
  const prices = nightPricesOf(
    tx,
    list.map((s) => s.id),
  );
  const firstNightCents = list.reduce((n, s) => n + (prices.find((p) => p.stayId === s.id && p.date === s.arrival)?.priceCents ?? 0), 0);
  return { arrival: r.arrival, firstNightCents, totalCents: sum(prices) };
}

export interface FeeProposal {
  feeCents: number;
  snapshot: CancellationSnapshot;
  daysBeforeArrival: number;
}

/** Vorschlag der Stornogebühr nach den Bedingungen der Reservierung (Stand Hoteldatum). */
export function proposeCancellation(ctx: ServiceContext, id: string): FeeProposal {
  requireAuthenticated(ctx);
  const r = getReservationRow(ctx.tx, id);
  const hotelDate = readHotelDate(ctx.tx);
  return {
    feeCents: proposeCancellationFee(r.cancellationSnapshot, feeBasis(ctx.tx, r), hotelDate),
    snapshot: r.cancellationSnapshot,
    daysBeforeArrival: daysBetween(hotelDate, r.arrival),
  };
}

/**
 * Stornieren mit Grund. Die Gebühr ist der Vorschlag oder ein angepasster Betrag; gebucht wird
 * sie mit M5 auf das Konto. Die Zimmer werden sofort frei.
 */
export function cancelReservation(ctx: ServiceContext, id: string, input: { reason: string; feeCents?: number | null }): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const r = getReservationRow(ctx.tx, id);
  if (!EDITABLE_STATUSES.includes(r.status)) throw new DomainError('errors.statusTransition', { from: r.status, to: 'cancelled' });
  const reason = input.reason.trim();
  if (!reason) throw new ValidationError({ reason: 'errors.cancelReason' });
  const fee = input.feeCents ?? proposeCancellation(ctx, id).feeCents;
  if (!Number.isInteger(fee) || fee < 0) throw new ValidationError({ feeCents: 'errors.amount' });
  return changeStatus(ctx, id, 'cancelled', { cancelReason: reason.slice(0, 500), cancelledAt: ctx.now().toISOString(), cancellationFeeCents: fee, optionExpires: null }, 'cancel');
}

export function proposeNoShow(ctx: ServiceContext, id: string): number {
  requireAuthenticated(ctx);
  const r = getReservationRow(ctx.tx, id);
  return proposeNoShowFee(r.cancellationSnapshot, feeBasis(ctx.tx, r));
}

/** No-Show: nur bestätigte Reservierungen, frühestens am Anreisetag (Hoteldatum). */
export function markNoShow(ctx: ServiceContext, id: string, input: { feeCents?: number | null } = {}): ReservationResult {
  requirePermission(ctx, RESERVATIONS_PERMISSIONS.write);
  const r = getReservationRow(ctx.tx, id);
  if (r.status !== 'confirmed') throw new DomainError('errors.statusTransition', { from: r.status, to: 'no_show' });
  if (readHotelDate(ctx.tx) < r.arrival) throw new DomainError('errors.noShowTooEarly', { day: r.arrival });
  const fee = input.feeCents ?? proposeNoShow(ctx, id);
  if (!Number.isInteger(fee) || fee < 0) throw new ValidationError({ feeCents: 'errors.amount' });
  return changeStatus(ctx, id, 'no_show', { noshowFeeCents: fee }, 'no_show');
}

/** Abgelaufene Optionen (Cockpit-Aufgabe; sie werden nicht automatisch storniert). */
export function expiredOptions(tx: Tx): ReservationRow[] {
  const hotelDate = readHotelDate(tx);
  return tx
    .select()
    .from(reservations)
    .where(eq(reservations.status, 'option'))
    .all()
    .filter((r) => r.optionExpires !== null && r.optionExpires < hotelDate)
    .sort((a, b) => (a.optionExpires ?? '').localeCompare(b.optionExpires ?? ''));
}

/** Zimmer-ID zu einer Nummer (für Tests und Importe). */
export function roomIdByNumber(tx: Tx, number: string): string {
  const room = listRoomsUnchecked(tx).find((r) => r.number === number);
  if (!room) throw new NotFoundError('room');
  return room.id;
}

export function staysForReservations(tx: Tx, ids: string[]): StayRow[] {
  if (!ids.length) return [];
  return tx.select().from(stays).where(and(inArray(stays.reservationId, ids))).all();
}
