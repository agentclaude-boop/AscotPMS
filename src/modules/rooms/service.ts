import { and, asc, count, eq, gte, inArray, isNull, lte, ne } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/lib/audit';
import type { Tx } from '@/lib/db/client';
import { newId } from '@/lib/db/columns';
import { DomainError, NotFoundError, ValidationError } from '@/lib/errors';
import { requireAuthenticated, requirePermission } from '@/lib/permissions/require';
import type { ServiceContext } from '@/lib/service/context';
import { daysInclusive, isDay, rangesOverlapInclusive } from '@/lib/time/days';
import { parseInput } from '@/lib/validation';
import { readHotelDate } from '@/modules/settings';
import { ROOMS_PERMISSIONS } from './permissions';
import {
  roomBlocks,
  roomCategories,
  roomNights,
  rooms,
  type RoomBlockRow,
  type RoomCategoryRow,
  type RoomRow,
} from './schema';

function actorId(ctx: ServiceContext): string | null {
  return ctx.actor.kind === 'user' ? ctx.actor.userId : null;
}

// ---------------------------------------------------------------------------
// Zimmer
// ---------------------------------------------------------------------------

export function listRooms(ctx: ServiceContext): RoomRow[] {
  requireAuthenticated(ctx);
  return listRoomsUnchecked(ctx.tx);
}

export function listRoomsUnchecked(tx: Tx): RoomRow[] {
  return tx.select().from(rooms).orderBy(asc(rooms.sortOrder), asc(rooms.number)).all();
}

export function getRoom(ctx: ServiceContext, id: string): RoomRow {
  requireAuthenticated(ctx);
  return getRoomRow(ctx.tx, id);
}

function getRoomRow(tx: Tx, id: string): RoomRow {
  const room = tx.select().from(rooms).where(eq(rooms.id, id)).get();
  if (!room) throw new NotFoundError('room');
  return room;
}

const optionalInt = (min: number, max: number) =>
  z.union([z.literal('').transform(() => null), z.null(), z.coerce.number().int().min(min).max(max)]);

const roomSchema = z.object({
  floor: z.string().trim().max(20).transform((v) => v || null),
  beds: optionalInt(1, 10),
  extraBedPossible: z.union([z.literal('').transform(() => null), z.null(), z.boolean(), z.enum(['yes', 'no']).transform((v) => v === 'yes')]),
  features: z
    .union([z.string(), z.array(z.string())])
    .transform((v) => (Array.isArray(v) ? v : v.split(',')).map((f) => f.trim()).filter(Boolean)),
  sortOrder: z.coerce.number().int().min(0).max(9999),
  active: z.union([z.boolean(), z.enum(['on', 'true', 'false', '']).transform((v) => v === 'on' || v === 'true')]),
});

function roomSnapshot(room: RoomRow) {
  return { number: room.number, floor: room.floor, beds: room.beds, extraBedPossible: room.extraBedPossible, features: room.features, sortOrder: room.sortOrder, active: room.active };
}

/** Zimmer-Stammdaten ändern. Deaktivieren nur ohne künftige Belegung und ohne Überbuchung. */
export function updateRoom(ctx: ServiceContext, id: string, input: Record<string, unknown>): RoomRow {
  requirePermission(ctx, ROOMS_PERMISSIONS.write);
  const before = getRoomRow(ctx.tx, id);
  const data = parseInput(roomSchema, input, { beds: 'errors.beds', sortOrder: 'errors.invalidValue' });
  if (before.active && !data.active) {
    const today = readHotelDate(ctx.tx);
    const future = ctx.tx
      .select({ date: roomNights.date })
      .from(roomNights)
      .where(and(eq(roomNights.roomId, id), gte(roomNights.date, today), isNull(roomNights.blockId)))
      .orderBy(asc(roomNights.date))
      .all();
    if (future.length) throw new DomainError('errors.roomHasFutureStays', { room: before.number, from: future[0]!.date });
  }
  ctx.tx.update(rooms).set({ ...data, updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) }).where(eq(rooms.id, id)).run();
  if (before.active && !data.active) {
    // OOO-Sperren des Zimmers bleiben bestehen; die Hauskapazität sinkt um eins.
    assertCapacity(ctx.tx, futureDates(ctx.tx, readHotelDate(ctx.tx)));
  }
  const after = getRoomRow(ctx.tx, id);
  recordAudit(ctx, { entityType: 'room', entityId: id, action: 'update', before: roomSnapshot(before), after: roomSnapshot(after) });
  ctx.events.emit('room.changed', { roomId: id });
  return after;
}

// ---------------------------------------------------------------------------
// Kategorien
// ---------------------------------------------------------------------------

export function listCategories(ctx: ServiceContext): RoomCategoryRow[] {
  requireAuthenticated(ctx);
  return listCategoriesUnchecked(ctx.tx);
}

export function listCategoriesUnchecked(tx: Tx): RoomCategoryRow[] {
  return tx.select().from(roomCategories).orderBy(asc(roomCategories.sortOrder), asc(roomCategories.code)).all();
}

export function getCategoryUnchecked(tx: Tx, id: string): RoomCategoryRow {
  const row = tx.select().from(roomCategories).where(eq(roomCategories.id, id)).get();
  if (!row) throw new NotFoundError('room_category');
  return row;
}

const categorySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,10}$/),
  name: z.string().trim().min(1).max(60),
  defaultOccupancy: z.coerce.number().int().min(1).max(10),
  sortOrder: z.coerce.number().int().min(0).max(9999),
  active: z.union([z.boolean(), z.enum(['on', 'true', 'false', '']).transform((v) => v === 'on' || v === 'true')]).default(true),
});

const categoryMessages = { code: 'errors.categoryCode', name: 'errors.required', defaultOccupancy: 'errors.occupancy' } as const;

function categorySnapshot(c: RoomCategoryRow) {
  return { code: c.code, name: c.name, defaultOccupancy: c.defaultOccupancy, sortOrder: c.sortOrder, active: c.active };
}

function assertCategoryCodeFree(tx: Tx, code: string, exceptId?: string): void {
  const conditions = [eq(roomCategories.code, code)];
  if (exceptId) conditions.push(ne(roomCategories.id, exceptId));
  if (tx.select({ id: roomCategories.id }).from(roomCategories).where(and(...conditions)).get()) {
    throw new ValidationError({ code: 'errors.categoryCodeTaken' });
  }
}

export function createCategory(ctx: ServiceContext, input: Record<string, unknown>): RoomCategoryRow {
  requirePermission(ctx, ROOMS_PERMISSIONS.write);
  const data = parseInput(categorySchema, input, categoryMessages);
  assertCategoryCodeFree(ctx.tx, data.code);
  const nowIso = ctx.now().toISOString();
  const row: RoomCategoryRow = { id: newId(), ...data, createdAt: nowIso, updatedAt: nowIso, createdBy: actorId(ctx), updatedBy: actorId(ctx) };
  ctx.tx.insert(roomCategories).values(row).run();
  recordAudit(ctx, { entityType: 'room_category', entityId: row.id, action: 'create', after: categorySnapshot(row) });
  return row;
}

/** Kategorien werden nicht gelöscht (Reservierungen verweisen darauf), nur deaktiviert. */
export function updateCategory(ctx: ServiceContext, id: string, input: Record<string, unknown>): RoomCategoryRow {
  requirePermission(ctx, ROOMS_PERMISSIONS.write);
  const before = getCategoryUnchecked(ctx.tx, id);
  const data = parseInput(categorySchema, input, categoryMessages);
  assertCategoryCodeFree(ctx.tx, data.code, id);
  ctx.tx.update(roomCategories).set({ ...data, updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) }).where(eq(roomCategories.id, id)).run();
  const after = getCategoryUnchecked(ctx.tx, id);
  recordAudit(ctx, { entityType: 'room_category', entityId: id, action: 'update', before: categorySnapshot(before), after: categorySnapshot(after) });
  return after;
}

// ---------------------------------------------------------------------------
// Belegung (room_nights) und Hauskapazität
// ---------------------------------------------------------------------------

export function activeRoomCount(tx: Tx): number {
  return tx.select({ n: count() }).from(rooms).where(eq(rooms.active, true)).get()?.n ?? 0;
}

function futureDates(tx: Tx, from: string): string[] {
  return tx
    .selectDistinct({ date: roomNights.date })
    .from(roomNights)
    .where(gte(roomNights.date, from))
    .all()
    .map((r) => r.date);
}

/** Je Nacht dürfen nicht mehr Einträge bestehen als aktive Zimmer (D-058). */
function assertCapacity(tx: Tx, dates: string[]): void {
  if (dates.length === 0) return;
  const full = nightUsage(tx, dates)
    .filter((u) => u.blocked + u.occupied > u.capacity)
    .map((u) => u.date)
    .sort();
  if (full.length) throw new DomainError('errors.houseFull', { dates: full.join(', ') });
}

export interface OccupyInput {
  stayId: string;
  /** null = nicht zugeteilt: zählt nur gegen die Hauskapazität. */
  roomId: string | null;
  nights: string[];
}

/**
 * Belegt die Nächte eines Aufenthalts. Wirft, wenn das Zimmer in einer der Nächte belegt oder
 * gesperrt ist oder das Haus voll ist. Läuft in der Transaktion des Aufrufers.
 */
export function occupyStay(ctx: ServiceContext, input: OccupyInput): void {
  if (input.nights.length === 0) return;
  if (input.roomId) {
    const room = getRoomRow(ctx.tx, input.roomId);
    if (!room.active) throw new DomainError('errors.roomInactive', { room: room.number });
    const conflicts = ctx.tx
      .select({ date: roomNights.date, blockId: roomNights.blockId })
      .from(roomNights)
      .where(and(eq(roomNights.roomId, input.roomId), inArray(roomNights.date, input.nights)))
      .orderBy(asc(roomNights.date))
      .all();
    if (conflicts.length) {
      const blocked = conflicts.some((c) => c.blockId);
      throw new DomainError(blocked ? 'errors.roomBlocked' : 'errors.roomOccupied', {
        room: room.number,
        dates: conflicts.map((c) => c.date).join(', '),
      });
    }
  }
  const nowIso = ctx.now().toISOString();
  // Der eindeutige Index (room_id, date) ist die letzte Sicherung, falls die Prüfung oben umgangen würde.
  ctx.tx
    .insert(roomNights)
    .values(input.nights.map((date) => ({ id: newId(), roomId: input.roomId, date, stayId: input.stayId, blockId: null, createdAt: nowIso, updatedAt: nowIso, createdBy: actorId(ctx), updatedBy: actorId(ctx) })))
    .run();
  assertCapacity(ctx.tx, input.nights);
}

/** Gibt alle Nächte eines Aufenthalts frei (Storno, vor dem Verschieben). */
export function releaseStay(ctx: ServiceContext, stayId: string): void {
  ctx.tx.delete(roomNights).where(eq(roomNights.stayId, stayId)).run();
}

export interface NightUsage {
  date: string;
  capacity: number;
  blocked: number;
  occupied: number;
  free: number;
}

/** Hausweite Belegung je Nacht (Kategoriespiegel, Cockpit). */
export function nightUsage(tx: Tx, days: string[]): NightUsage[] {
  const capacity = activeRoomCount(tx);
  const rows = days.length
    ? tx
        .select({ date: roomNights.date, stayId: roomNights.stayId, blockId: roomNights.blockId, roomActive: rooms.active })
        .from(roomNights)
        .leftJoin(rooms, eq(rooms.id, roomNights.roomId))
        .where(inArray(roomNights.date, days))
        .all()
    : [];
  return days.map((date) => {
    const ofDay = rows.filter((r) => r.date === date);
    // Sperren an deaktivierten Zimmern verringern die Kapazität nicht ein zweites Mal.
    const blocked = ofDay.filter((r) => r.blockId && r.roomActive).length;
    const occupied = ofDay.filter((r) => r.stayId).length;
    return { date, capacity, blocked, occupied, free: Math.max(0, capacity - blocked - occupied) };
  });
}

// ---------------------------------------------------------------------------
// Sperren
// ---------------------------------------------------------------------------

const blockSchema = z
  .object({
    roomId: z.string().min(1),
    from: z.string().refine(isDay),
    to: z.string().refine(isDay),
    type: z.enum(['ooo', 'oos']),
    reason: z.string().trim().min(1).max(200),
  })
  .refine((v) => v.from <= v.to, { path: ['to'] });

const blockMessages = { from: 'errors.day', to: 'errors.blockRange', reason: 'errors.required', roomId: 'errors.required' } as const;

function blockSnapshot(b: RoomBlockRow) {
  return { roomId: b.roomId, from: b.from, to: b.to, type: b.type, reason: b.reason, releasedAt: b.releasedAt };
}

function getBlockRow(tx: Tx, id: string): RoomBlockRow {
  const b = tx.select().from(roomBlocks).where(eq(roomBlocks.id, id)).get();
  if (!b) throw new NotFoundError('room_block');
  return b;
}

function occupyBlock(ctx: ServiceContext, block: RoomBlockRow): void {
  if (block.type !== 'ooo' || block.releasedAt) return;
  const nights = daysInclusive(block.from, block.to);
  const room = getRoomRow(ctx.tx, block.roomId);
  const conflicts = ctx.tx
    .select({ date: roomNights.date })
    .from(roomNights)
    .where(and(eq(roomNights.roomId, block.roomId), inArray(roomNights.date, nights)))
    .orderBy(asc(roomNights.date))
    .all();
  if (conflicts.length) throw new DomainError('errors.blockConflict', { room: room.number, dates: conflicts.map((c) => c.date).join(', ') });
  const nowIso = ctx.now().toISOString();
  ctx.tx
    .insert(roomNights)
    .values(nights.map((date) => ({ id: newId(), roomId: block.roomId, date, stayId: null, blockId: block.id, createdAt: nowIso, updatedAt: nowIso })))
    .run();
  assertCapacity(ctx.tx, nights);
}

export function listBlocks(ctx: ServiceContext, range?: { from: string; to: string }): RoomBlockRow[] {
  requireAuthenticated(ctx);
  return listBlocksUnchecked(ctx.tx, range);
}

export function listBlocksUnchecked(tx: Tx, range?: { from: string; to: string }): RoomBlockRow[] {
  const conditions = [isNull(roomBlocks.releasedAt)];
  if (range) conditions.push(lte(roomBlocks.from, range.to), gte(roomBlocks.to, range.from));
  return tx.select().from(roomBlocks).where(and(...conditions)).orderBy(asc(roomBlocks.from)).all();
}

/** OOS-Sperren eines Zimmers in den Nächten (für Warnungen beim Buchen). */
export function oosBlocksFor(tx: Tx, roomId: string, nights: string[]): RoomBlockRow[] {
  if (!nights.length) return [];
  const from = nights[0]!;
  const to = nights[nights.length - 1]!;
  return listBlocksUnchecked(tx, { from, to }).filter((b) => b.roomId === roomId && b.type === 'oos' && rangesOverlapInclusive(b.from, b.to, from, to));
}

export function createBlock(ctx: ServiceContext, input: Record<string, unknown>): RoomBlockRow {
  requirePermission(ctx, ROOMS_PERMISSIONS.write);
  const data = parseInput(blockSchema, input, blockMessages);
  getRoomRow(ctx.tx, data.roomId);
  const nowIso = ctx.now().toISOString();
  const row: RoomBlockRow = { id: newId(), ...data, releasedAt: null, createdAt: nowIso, updatedAt: nowIso, createdBy: actorId(ctx), updatedBy: actorId(ctx) };
  ctx.tx.insert(roomBlocks).values(row).run();
  occupyBlock(ctx, row);
  recordAudit(ctx, { entityType: 'room_block', entityId: row.id, action: 'create', after: blockSnapshot(row) });
  ctx.events.emit('room.changed', { roomId: row.roomId });
  return row;
}

export function updateBlock(ctx: ServiceContext, id: string, input: Record<string, unknown>): RoomBlockRow {
  requirePermission(ctx, ROOMS_PERMISSIONS.write);
  const before = getBlockRow(ctx.tx, id);
  if (before.releasedAt) throw new DomainError('errors.blockReleased');
  const data = parseInput(blockSchema, { ...input, roomId: before.roomId }, blockMessages);
  ctx.tx.delete(roomNights).where(eq(roomNights.blockId, id)).run();
  ctx.tx.update(roomBlocks).set({ ...data, updatedAt: ctx.now().toISOString(), updatedBy: actorId(ctx) }).where(eq(roomBlocks.id, id)).run();
  const after = getBlockRow(ctx.tx, id);
  occupyBlock(ctx, after);
  recordAudit(ctx, { entityType: 'room_block', entityId: id, action: 'update', before: blockSnapshot(before), after: blockSnapshot(after) });
  ctx.events.emit('room.changed', { roomId: after.roomId });
  return after;
}

/** Sperre aufheben: Nächte werden frei, die Sperre bleibt mit Zeitpunkt im Verlauf. */
export function releaseBlock(ctx: ServiceContext, id: string): RoomBlockRow {
  requirePermission(ctx, ROOMS_PERMISSIONS.write);
  const before = getBlockRow(ctx.tx, id);
  if (before.releasedAt) return before;
  const nowIso = ctx.now().toISOString();
  ctx.tx.delete(roomNights).where(eq(roomNights.blockId, id)).run();
  ctx.tx.update(roomBlocks).set({ releasedAt: nowIso, updatedAt: nowIso, updatedBy: actorId(ctx) }).where(eq(roomBlocks.id, id)).run();
  const after = getBlockRow(ctx.tx, id);
  recordAudit(ctx, { entityType: 'room_block', entityId: id, action: 'release', before: blockSnapshot(before), after: blockSnapshot(after) });
  ctx.events.emit('room.changed', { roomId: after.roomId });
  return after;
}
