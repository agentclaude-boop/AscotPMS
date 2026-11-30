import { and, asc, desc, eq, gte, inArray, lte, or, type SQL } from 'drizzle-orm';
import { queryAudit, type AuditRow } from '@/lib/audit';
import type { Tx } from '@/lib/db/client';
import { requireAuthenticated } from '@/lib/permissions/require';
import type { ServiceContext } from '@/lib/service/context';
import { addDaysTo, daysInclusive, nightsOf } from '@/lib/time/days';
import { holidaysBetween } from '@/lib/time/holidays';
import { companies, guests, guestSortName, normalizeSearch, type CompanyRow, type GuestRow } from '@/modules/guests';
import { getPricelistUnchecked, type CancellationSnapshot } from '@/modules/pricelists';
import { listBlocksUnchecked, listCategoriesUnchecked, listRoomsUnchecked, nightUsage, type NightUsage, type RoomBlockRow } from '@/modules/rooms';
import { parseReservationNumber, readHotelDate, reservationCodeFormatter } from '@/modules/settings';
import { userDisplayNames } from '@/modules/users';
import { reservations, stays, type ReservationRow, type ReservationSource, type ReservationStatus, type StayNightPriceRow, type StayRow } from './schema';
import { nightPricesOf, staysOf } from './service';

function sumPrices(prices: { priceCents: number | null }[]): number {
  return prices.reduce((n, p) => n + (p.priceCents ?? 0), 0);
}

const VISIBLE_IN_PLAN: ReservationStatus[] = ['inquiry', 'option', 'confirmed', 'checked_in', 'checked_out'];

// ---------------------------------------------------------------------------
// Einzelne Reservierung
// ---------------------------------------------------------------------------

export interface StayView extends StayRow {
  roomNumber: string | null;
  categoryCode: string;
  categoryName: string;
  nights: (StayNightPriceRow & { pricelistName: string | null })[];
  totalCents: number;
}

export interface ReservationView {
  reservation: ReservationRow;
  code: string;
  guest: GuestRow;
  company: CompanyRow | null;
  stays: StayView[];
  totalCents: number;
  pricelistName: string | null;
  snapshot: CancellationSnapshot;
}

export function getReservationView(ctx: ServiceContext, id: string): ReservationView {
  requireAuthenticated(ctx);
  const tx = ctx.tx;
  const r = tx.select().from(reservations).where(eq(reservations.id, id)).get();
  if (!r) throw new Error('not found');
  const format = reservationCodeFormatter(tx);
  const guest = tx.select().from(guests).where(eq(guests.id, r.guestId)).get()!;
  const company = r.companyId ? (tx.select().from(companies).where(eq(companies.id, r.companyId)).get() ?? null) : null;
  const rooms = new Map(listRoomsUnchecked(tx).map((x) => [x.id, x.number]));
  const categories = new Map(listCategoriesUnchecked(tx).map((c) => [c.id, c]));
  const list = staysOf(tx, id);
  const prices = nightPricesOf(
    tx,
    list.map((s) => s.id),
  );
  const listNames = new Map<string, string>();
  const nameOf = (pid: string | null) => {
    if (!pid) return null;
    if (!listNames.has(pid)) listNames.set(pid, getPricelistUnchecked(tx, pid).name);
    return listNames.get(pid)!;
  };
  const stayViews: StayView[] = list.map((s) => {
    const nights = prices.filter((p) => p.stayId === s.id).map((p) => ({ ...p, pricelistName: nameOf(p.pricelistId) }));
    const cat = categories.get(s.categoryId)!;
    return { ...s, roomNumber: s.roomId ? (rooms.get(s.roomId) ?? null) : null, categoryCode: cat.code, categoryName: cat.name, nights, totalCents: sumPrices(nights) };
  });
  return {
    reservation: r,
    code: format(r.kind, r.number),
    guest,
    company,
    stays: stayViews,
    totalCents: stayViews.filter((s) => s.status !== 'cancelled').reduce((n, s) => n + s.totalCents, 0),
    pricelistName: nameOf(r.pricelistId),
    snapshot: r.cancellationSnapshot,
  };
}

// ---------------------------------------------------------------------------
// Liste mit Suche
// ---------------------------------------------------------------------------

export interface ReservationListFilter {
  q?: string;
  status?: ReservationStatus | '';
  source?: ReservationSource | '';
  /** Aufenthalte, die den Zeitraum berühren */
  from?: string;
  to?: string;
  limit?: number;
}

export interface ReservationListItem {
  id: string;
  code: string;
  status: ReservationStatus;
  source: ReservationSource;
  guestName: string;
  companyName: string | null;
  arrival: string;
  departure: string;
  nights: number;
  rooms: string[];
  unassigned: number;
  totalCents: number;
  externalRef: string;
  optionExpires: string | null;
}

export function listReservations(ctx: ServiceContext, filter: ReservationListFilter = {}): ReservationListItem[] {
  requireAuthenticated(ctx);
  const tx = ctx.tx;
  const conditions: SQL[] = [];
  if (filter.status) conditions.push(eq(reservations.status, filter.status));
  if (filter.source) conditions.push(eq(reservations.source, filter.source));
  if (filter.from) conditions.push(gte(reservations.departure, filter.from));
  if (filter.to) conditions.push(lte(reservations.arrival, filter.to));
  const q = filter.q?.trim() ?? '';
  if (q) {
    const n = parseReservationNumber(q);
    const text = normalizeSearch(q);
    const guestIds = tx
      .select({ id: guests.id, s: guests.searchText })
      .from(guests)
      .all()
      .filter((g) => text.split(' ').every((t) => g.s.includes(t)))
      .map((g) => g.id);
    const companyIds = tx
      .select({ id: companies.id, s: companies.searchText })
      .from(companies)
      .all()
      .filter((c) => c.s.includes(text))
      .map((c) => c.id);
    const any: SQL[] = [eq(reservations.externalRef, q)];
    if (n !== null) any.push(eq(reservations.number, n));
    if (guestIds.length) any.push(inArray(reservations.guestId, guestIds));
    if (companyIds.length) any.push(inArray(reservations.companyId, companyIds));
    conditions.push(or(...any)!);
  }
  const rows = tx
    .select()
    .from(reservations)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(reservations.arrival), desc(reservations.number))
    .limit(filter.limit ?? 200)
    .all();
  return toListItems(tx, rows);
}

function toListItems(tx: Tx, rows: ReservationRow[]): ReservationListItem[] {
  if (!rows.length) return [];
  const format = reservationCodeFormatter(tx);
  const ids = rows.map((r) => r.id);
  const stayRows = tx.select().from(stays).where(inArray(stays.reservationId, ids)).all();
  const prices = nightPricesOf(
    tx,
    stayRows.map((s) => s.id),
  );
  const guestRows = new Map(
    tx
      .select()
      .from(guests)
      .where(
        inArray(
          guests.id,
          rows.map((r) => r.guestId),
        ),
      )
      .all()
      .map((g) => [g.id, g]),
  );
  const companyIds = rows.map((r) => r.companyId).filter((x): x is string => !!x);
  const companyRows = new Map(companyIds.length ? tx.select().from(companies).where(inArray(companies.id, companyIds)).all().map((c) => [c.id, c.name]) : []);
  const roomNumbers = new Map(listRoomsUnchecked(tx).map((r) => [r.id, r.number]));
  return rows.map((r) => {
    const own = stayRows.filter((s) => s.reservationId === r.id && s.status !== 'cancelled');
    const ownPrices = prices.filter((p) => own.some((s) => s.id === p.stayId));
    const g = guestRows.get(r.guestId);
    return {
      id: r.id,
      code: format(r.kind, r.number),
      status: r.status,
      source: r.source,
      guestName: g ? guestSortName(g) : '–',
      companyName: r.companyId ? (companyRows.get(r.companyId) ?? null) : null,
      arrival: r.arrival,
      departure: r.departure,
      nights: nightsOf(r.arrival, r.departure).length,
      rooms: own
        .map((s) => (s.roomId ? roomNumbers.get(s.roomId) : null))
        .filter((x): x is string => !!x)
        .sort((a, b) => Number(a) - Number(b)),
      unassigned: own.filter((s) => !s.roomId).length,
      totalCents: sumPrices(ownPrices),
      externalRef: r.externalRef,
      optionExpires: r.optionExpires,
    };
  });
}

// ---------------------------------------------------------------------------
// Zimmerplan
// ---------------------------------------------------------------------------

export interface PlanStay {
  id: string;
  reservationId: string;
  code: string;
  roomId: string | null;
  categoryId: string;
  categoryCode: string;
  arrival: string;
  departure: string;
  status: ReservationStatus;
  guestName: string;
  companyName: string | null;
  adults: number;
  children: number;
  totalCents: number;
  nightsWithoutPrice: number;
  notes: string;
}

export interface PlanData {
  from: string;
  to: string;
  hotelDate: string;
  rooms: { id: string; number: string; active: boolean }[];
  categories: { id: string; code: string; name: string; defaultOccupancy: number }[];
  stays: PlanStay[];
  blocks: RoomBlockRow[];
  holidays: Record<string, string>;
}

/** Daten für den sichtbaren Zeitraum des Zimmerplans (from bis to einschließlich). */
export function planData(ctx: ServiceContext, from: string, to: string): PlanData {
  requireAuthenticated(ctx);
  const tx = ctx.tx;
  const format = reservationCodeFormatter(tx);
  const categories = listCategoriesUnchecked(tx);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const stayRows = tx
    .select({ s: stays, r: reservations })
    .from(stays)
    .innerJoin(reservations, eq(reservations.id, stays.reservationId))
    .where(and(lte(stays.arrival, to), gte(stays.departure, from), inArray(stays.status, VISIBLE_IN_PLAN)))
    .orderBy(asc(stays.arrival))
    .all();
  const prices = nightPricesOf(
    tx,
    stayRows.map((x) => x.s.id),
  );
  const guestIds = [...new Set(stayRows.map((x) => x.r.guestId))];
  const guestMap = new Map(guestIds.length ? tx.select().from(guests).where(inArray(guests.id, guestIds)).all().map((g) => [g.id, g]) : []);
  const companyIds = [...new Set(stayRows.map((x) => x.r.companyId).filter((x): x is string => !!x))];
  const companyMap = new Map(companyIds.length ? tx.select().from(companies).where(inArray(companies.id, companyIds)).all().map((c) => [c.id, c.name]) : []);
  return {
    from,
    to,
    hotelDate: readHotelDate(tx),
    rooms: listRoomsUnchecked(tx).map((r) => ({ id: r.id, number: r.number, active: r.active })),
    categories: categories.filter((c) => c.active).map((c) => ({ id: c.id, code: c.code, name: c.name, defaultOccupancy: c.defaultOccupancy })),
    stays: stayRows.map(({ s, r }) => {
      const own = prices.filter((p) => p.stayId === s.id);
      const g = guestMap.get(r.guestId);
      return {
        id: s.id,
        reservationId: r.id,
        code: format(r.kind, r.number),
        roomId: s.roomId,
        categoryId: s.categoryId,
        categoryCode: catById.get(s.categoryId)?.code ?? '',
        arrival: s.arrival,
        departure: s.departure,
        status: s.status,
        guestName: g ? guestSortName(g) : '–',
        companyName: r.companyId ? (companyMap.get(r.companyId) ?? null) : null,
        adults: s.adults,
        children: s.children,
        totalCents: sumPrices(own),
        nightsWithoutPrice: own.filter((p) => p.priceCents === null).length,
        notes: [r.notes, s.notes].filter(Boolean).join(' · '),
      };
    }),
    blocks: listBlocksUnchecked(tx, { from, to }),
    holidays: holidaysBetween(from, to),
  };
}

// ---------------------------------------------------------------------------
// Cockpit: Anreisen, Abreisen, Inhouse, freie Zimmer
// ---------------------------------------------------------------------------

export interface DayListItem {
  stayId: string;
  reservationId: string;
  code: string;
  guestName: string;
  roomNumber: string | null;
  categoryCode: string;
  status: ReservationStatus;
  adults: number;
  children: number;
}

function dayList(tx: Tx, where: SQL): DayListItem[] {
  const format = reservationCodeFormatter(tx);
  const rows = tx.select({ s: stays, r: reservations }).from(stays).innerJoin(reservations, eq(reservations.id, stays.reservationId)).where(where).all();
  const rooms = new Map(listRoomsUnchecked(tx).map((r) => [r.id, r.number]));
  const cats = new Map(listCategoriesUnchecked(tx).map((c) => [c.id, c.code]));
  const guestIds = [...new Set(rows.map((x) => x.r.guestId))];
  const guestMap = new Map(guestIds.length ? tx.select().from(guests).where(inArray(guests.id, guestIds)).all().map((g) => [g.id, g]) : []);
  return rows
    .map(({ s, r }) => ({
      stayId: s.id,
      reservationId: r.id,
      code: format(r.kind, r.number),
      guestName: guestMap.get(r.guestId) ? guestSortName(guestMap.get(r.guestId)!) : '–',
      roomNumber: s.roomId ? (rooms.get(s.roomId) ?? null) : null,
      categoryCode: cats.get(s.categoryId) ?? '',
      status: s.status,
      adults: s.adults,
      children: s.children,
    }))
    .sort((a, b) => (Number(a.roomNumber ?? 9999) - Number(b.roomNumber ?? 9999)) || a.guestName.localeCompare(b.guestName));
}

export function arrivalsOn(ctx: ServiceContext, day: string): DayListItem[] {
  requireAuthenticated(ctx);
  return dayList(ctx.tx, and(eq(stays.arrival, day), inArray(stays.status, ['option', 'confirmed', 'checked_in']))!);
}

export function departuresOn(ctx: ServiceContext, day: string): DayListItem[] {
  requireAuthenticated(ctx);
  return dayList(ctx.tx, and(eq(stays.departure, day), inArray(stays.status, ['confirmed', 'checked_in', 'checked_out']))!);
}

export function inhouseCount(tx: Tx): number {
  return tx.select({ id: stays.id }).from(stays).where(eq(stays.status, 'checked_in')).all().length;
}

// ---------------------------------------------------------------------------
// Kategoriespiegel (D-059)
// ---------------------------------------------------------------------------

export interface MirrorData {
  days: string[];
  usage: NightUsage[];
  categories: { id: string; code: string; name: string; booked: number[] }[];
  unassigned: number[];
  inquiries: number[];
}

export function categoryMirror(ctx: ServiceContext, from: string, dayCount: number): MirrorData {
  requireAuthenticated(ctx);
  const tx = ctx.tx;
  const days = daysInclusive(from, addDaysTo(from, dayCount - 1));
  const last = days.at(-1)!;
  const rows = tx
    .select()
    .from(stays)
    .where(and(lte(stays.arrival, last), gte(stays.departure, addDaysTo(from, 1))))
    .all()
    .filter((s) => s.status !== 'cancelled' && s.status !== 'no_show' && s.status !== 'checked_out');
  const covers = (s: StayRow, day: string) => s.arrival <= day && s.departure > day;
  const occupying = rows.filter((s) => s.status !== 'inquiry');
  return {
    days,
    usage: nightUsage(tx, days),
    categories: listCategoriesUnchecked(tx)
      .filter((c) => c.active)
      .map((c) => ({ id: c.id, code: c.code, name: c.name, booked: days.map((d) => occupying.filter((s) => s.categoryId === c.id && covers(s, d)).length) })),
    unassigned: days.map((d) => occupying.filter((s) => !s.roomId && covers(s, d)).length),
    inquiries: days.map((d) => rows.filter((s) => s.status === 'inquiry' && covers(s, d)).length),
  };
}

// ---------------------------------------------------------------------------
// Buchungsjournal (aus dem Audit)
// ---------------------------------------------------------------------------

export interface JournalEntry extends AuditRow {
  code: string | null;
  source: ReservationSource | null;
  guestName: string | null;
}

export function bookingJournal(ctx: ServiceContext, filter: { fromIso?: string; toIso?: string; userId?: string; source?: ReservationSource | ''; limit?: number }): JournalEntry[] {
  requireAuthenticated(ctx);
  const tx = ctx.tx;
  const entries = [...queryAudit(tx, { ...filter, entityType: 'reservation', limit: 2000 }), ...queryAudit(tx, { ...filter, entityType: 'stay', limit: 2000 })].sort(
    (a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id),
  );
  const stayIds = entries.filter((e) => e.entityType === 'stay').map((e) => e.entityId);
  const stayToRes = new Map(stayIds.length ? tx.select({ id: stays.id, r: stays.reservationId }).from(stays).where(inArray(stays.id, stayIds)).all().map((s) => [s.id, s.r]) : []);
  const resIds = [...new Set(entries.map((e) => (e.entityType === 'stay' ? stayToRes.get(e.entityId) : e.entityId)).filter((x): x is string => !!x))];
  const resMap = new Map(resIds.length ? tx.select().from(reservations).where(inArray(reservations.id, resIds)).all().map((r) => [r.id, r]) : []);
  const guestIds = [...new Set([...resMap.values()].map((r) => r.guestId))];
  const guestMap = new Map(guestIds.length ? tx.select().from(guests).where(inArray(guests.id, guestIds)).all().map((g) => [g.id, g]) : []);
  const format = reservationCodeFormatter(tx);
  return entries
    .map((e) => {
      const r = resMap.get(e.entityType === 'stay' ? (stayToRes.get(e.entityId) ?? '') : e.entityId);
      const g = r ? guestMap.get(r.guestId) : undefined;
      return { ...e, code: r ? format(r.kind, r.number) : null, source: r?.source ?? null, guestName: g ? guestSortName(g) : null };
    })
    .filter((e) => !filter.source || e.source === filter.source)
    .slice(0, filter.limit ?? 500);
}

// ---------------------------------------------------------------------------
// Verlauf einer Reservierung
// ---------------------------------------------------------------------------

export interface HistoryEntry {
  id: string;
  at: string;
  userName: string | null;
  entityType: string;
  action: string;
  before: unknown;
  after: unknown;
}

export function reservationHistory(ctx: ServiceContext, id: string): HistoryEntry[] {
  requireAuthenticated(ctx);
  const tx = ctx.tx;
  const names = userDisplayNames(tx);
  const stayIds = staysOf(tx, id).map((s) => s.id);
  const rows = [queryAudit(tx, { entityType: 'reservation', entityId: id, limit: 500 }), ...stayIds.map((s) => queryAudit(tx, { entityType: 'stay', entityId: s, limit: 500 }))].flat();
  return rows
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
    .map((r) => ({ id: r.id, at: r.at, userName: r.userId ? (names.get(r.userId) ?? null) : null, entityType: r.entityType, action: r.action, before: r.before, after: r.after }));
}
