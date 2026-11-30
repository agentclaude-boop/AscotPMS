import { eq } from 'drizzle-orm';
import { recordAudit } from '@/lib/audit';
import { newId } from '@/lib/db/columns';
import type { ServiceContext } from '@/lib/service/context';
import { roomCategories, rooms } from './schema';

/** Zimmernummern 1–39 und 141 (bewusst so, SPEC 2). */
export const ROOM_NUMBERS: string[] = [...Array.from({ length: 39 }, (_, i) => String(i + 1)), '141'];

export const DEFAULT_CATEGORIES = [
  { code: 'EZ', name: 'Einzelzimmer', defaultOccupancy: 1 },
  { code: 'DZ', name: 'Doppelzimmer', defaultOccupancy: 2 },
  { code: 'DZE', name: 'DZ zur Einzelnutzung', defaultOccupancy: 1 },
  { code: 'SUITE', name: 'Suite', defaultOccupancy: 2 },
];

/**
 * Zimmer nur mit Nummer und Sortierung (D-038).
 * TODO(OQ-22): Etage, Betten, Zustellbett und Ausstattung je Zimmer.
 */
export function seedRooms(ctx: ServiceContext): number {
  let created = 0;
  const nowIso = ctx.now().toISOString();
  ROOM_NUMBERS.forEach((number, index) => {
    if (ctx.tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.number, number)).get()) return;
    const row = { id: newId(), number, floor: null, beds: null, extraBedPossible: null, features: [], sortOrder: index + 1, active: true, createdAt: nowIso, updatedAt: nowIso };
    ctx.tx.insert(rooms).values(row).run();
    recordAudit(ctx, { entityType: 'room', entityId: row.id, action: 'create', after: { number, sortOrder: row.sortOrder, active: true } });
    created++;
  });
  return created;
}

export function seedCategories(ctx: ServiceContext): number {
  let created = 0;
  const nowIso = ctx.now().toISOString();
  DEFAULT_CATEGORIES.forEach((category, index) => {
    if (ctx.tx.select({ id: roomCategories.id }).from(roomCategories).where(eq(roomCategories.code, category.code)).get()) return;
    const row = { id: newId(), ...category, sortOrder: index + 1, createdAt: nowIso, updatedAt: nowIso };
    ctx.tx.insert(roomCategories).values(row).run();
    recordAudit(ctx, { entityType: 'room_category', entityId: row.id, action: 'create', after: category });
    created++;
  });
  return created;
}
