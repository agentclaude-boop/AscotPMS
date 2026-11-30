import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { auditLog } from '@/lib/audit/schema';
import { newId } from '@/lib/db/columns';
import { DomainError, PermissionDeniedError, ValidationError } from '@/lib/errors';
import { addDaysTo, nightsOf } from '@/lib/time/days';
import { readHotelDate } from '@/modules/settings';
import { actorFor, asSystem, createTestDb, run } from '@/test/helpers';
import {
  activeRoomCount,
  createBlock,
  createCategory,
  listRooms,
  nightUsage,
  occupyStay,
  oosBlocksFor,
  releaseBlock,
  releaseStay,
  updateBlock,
  updateCategory,
  updateRoom,
} from './index';
import { roomNights } from './schema';

type Db = ReturnType<typeof createTestDb>;

function roomId(db: Db, number: string): string {
  return asSystem(db, (ctx) => listRooms(ctx)).find((r) => r.number === number)!.id;
}

function occupy(db: Db, room: string | null, arrival: string, departure: string, stayId = newId()): string {
  asSystem(db, (ctx) => occupyStay(ctx, { stayId, roomId: room ? roomId(db, room) : null, nights: nightsOf(arrival, departure) }));
  return stayId;
}

function messageOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error.messageKey;
    throw error;
  }
  return 'kein Fehler';
}

describe('Belegung: Doppelbelegung ist unmöglich', () => {
  it('zweiter Aufenthalt im selben Zimmer in überlappenden Nächten wird abgelehnt', () => {
    const db = createTestDb();
    occupy(db, '12', '2026-12-01', '2026-12-04');
    expect(messageOf(() => occupy(db, '12', '2026-12-03', '2026-12-05'))).toBe('errors.roomOccupied');
    // Nichts von der abgelehnten Buchung bleibt übrig.
    expect(db.select().from(roomNights).all()).toHaveLength(3);
  });

  it('Abreisetag ist frei für die nächste Anreise', () => {
    const db = createTestDb();
    occupy(db, '12', '2026-12-01', '2026-12-04');
    expect(() => occupy(db, '12', '2026-12-04', '2026-12-06')).not.toThrow();
  });

  it('auch ein direkter Eintrag an der Prüfung vorbei scheitert am eindeutigen Index', () => {
    const db = createTestDb();
    occupy(db, '5', '2026-12-01', '2026-12-02');
    const now = new Date().toISOString();
    let message = '';
    try {
      db.insert(roomNights).values({ id: newId(), roomId: roomId(db, '5'), date: '2026-12-01', stayId: newId(), blockId: null, createdAt: now, updatedAt: now }).run();
    } catch (error) {
      message = String((error as { cause?: Error }).cause?.message ?? error);
    }
    expect(message).toMatch(/UNIQUE constraint failed/);
  });

  it('nicht zugeteilte Aufenthalte zählen gegen die Hauskapazität', () => {
    const db = createTestDb();
    expect(asSystem(db, (ctx) => activeRoomCount(ctx.tx))).toBe(40);
    for (let i = 0; i < 39; i++) occupy(db, null, '2026-12-10', '2026-12-11');
    occupy(db, '141', '2026-12-10', '2026-12-11');
    expect(messageOf(() => occupy(db, null, '2026-12-10', '2026-12-12'))).toBe('errors.houseFull');
    expect(messageOf(() => occupy(db, '1', '2026-12-10', '2026-12-11'))).toBe('errors.houseFull');
    // Eine Nacht später ist wieder Platz.
    expect(() => occupy(db, null, '2026-12-11', '2026-12-12')).not.toThrow();
  });

  it('Freigabe macht die Nächte wieder buchbar', () => {
    const db = createTestDb();
    const stay = occupy(db, '7', '2026-12-01', '2026-12-03');
    asSystem(db, (ctx) => releaseStay(ctx, stay));
    expect(() => occupy(db, '7', '2026-12-01', '2026-12-03')).not.toThrow();
  });
});

describe('Sperren', () => {
  it('OOO-Sperre belegt die Nächte; Buchung darauf wird abgelehnt', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => createBlock(ctx, { roomId: roomId(db, '3'), from: '2026-12-05', to: '2026-12-07', type: 'ooo', reason: 'Wasserschaden' }));
    expect(messageOf(() => occupy(db, '3', '2026-12-07', '2026-12-09'))).toBe('errors.roomBlocked');
    expect(() => occupy(db, '3', '2026-12-08', '2026-12-09')).not.toThrow();
    const usage = db.transaction((tx) => nightUsage(tx, ['2026-12-05', '2026-12-08']));
    expect(usage.map((u) => [u.date, u.blocked, u.occupied, u.free])).toEqual([
      ['2026-12-05', 1, 0, 39],
      ['2026-12-08', 0, 1, 39],
    ]);
  });

  it('OOO-Sperre auf belegtem Zimmer scheitert und nennt die Nächte', () => {
    const db = createTestDb();
    occupy(db, '3', '2026-12-06', '2026-12-08');
    const admin = actorFor(db, 'admin');
    expect(() => run(db, admin, (ctx) => createBlock(ctx, { roomId: roomId(db, '3'), from: '2026-12-05', to: '2026-12-07', type: 'ooo', reason: 'Maler' }))).toThrow(
      expect.objectContaining({ messageKey: 'errors.blockConflict', params: expect.objectContaining({ dates: '2026-12-06, 2026-12-07' }) }),
    );
  });

  it('OOS-Sperre belegt nichts, liefert aber eine Warnung', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => createBlock(ctx, { roomId: roomId(db, '9'), from: '2026-12-01', to: '2026-12-02', type: 'oos', reason: 'Fernseher defekt' }));
    expect(() => occupy(db, '9', '2026-12-01', '2026-12-03')).not.toThrow();
    expect(db.transaction((tx) => oosBlocksFor(tx, roomId(db, '9'), nightsOf('2026-12-02', '2026-12-04')))).toHaveLength(1);
  });

  it('Sperre ändern und aufheben gibt die Nächte frei; Verlauf im Audit', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    const block = run(db, admin, (ctx) => createBlock(ctx, { roomId: roomId(db, '4'), from: '2026-12-01', to: '2026-12-10', type: 'ooo', reason: 'Renovierung' }));
    run(db, admin, (ctx) => updateBlock(ctx, block.id, { from: '2026-12-01', to: '2026-12-03', type: 'ooo', reason: 'Renovierung' }));
    expect(() => occupy(db, '4', '2026-12-04', '2026-12-05')).not.toThrow();
    run(db, admin, (ctx) => releaseBlock(ctx, block.id));
    expect(() => occupy(db, '4', '2026-12-01', '2026-12-03')).not.toThrow();
    const actions = db.select().from(auditLog).where(eq(auditLog.entityId, block.id)).all().map((a) => a.action);
    expect(actions).toEqual(['create', 'update', 'release']);
  });

  it('Sperren nur mit rooms.write (Admin, Manager)', () => {
    const db = createTestDb();
    for (const login of ['rezeption', 'hk', 'buchhaltung']) {
      expect(() => run(db, actorFor(db, login), (ctx) => createBlock(ctx, { roomId: roomId(db, '1'), from: '2026-12-01', to: '2026-12-01', type: 'oos', reason: 'x' }))).toThrow(PermissionDeniedError);
    }
    expect(() => run(db, actorFor(db, 'manager'), (ctx) => createBlock(ctx, { roomId: roomId(db, '1'), from: '2026-12-01', to: '2026-12-01', type: 'oos', reason: 'x' }))).not.toThrow();
  });

  it('Ende vor Beginn wird abgelehnt', () => {
    const db = createTestDb();
    expect(() => run(db, actorFor(db, 'admin'), (ctx) => createBlock(ctx, { roomId: roomId(db, '1'), from: '2026-12-05', to: '2026-12-01', type: 'ooo', reason: 'x' }))).toThrow(ValidationError);
  });
});

describe('Zimmer-Stammdaten', () => {
  it('ändern mit Vorher/Nachher im Audit', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    const updated = run(db, admin, (ctx) => updateRoom(ctx, roomId(db, '141'), { floor: '1', beds: '2', extraBedPossible: 'yes', features: 'Balkon, Badewanne', sortOrder: 40, active: 'on' }));
    expect(updated).toMatchObject({ floor: '1', beds: 2, extraBedPossible: true, features: ['Balkon', 'Badewanne'] });
    const entry = db.select().from(auditLog).where(eq(auditLog.entityId, updated.id)).all().find((a) => a.action === 'update')!;
    expect(entry.before).toMatchObject({ beds: null });
    expect(entry.after).toMatchObject({ beds: 2 });
  });

  it('Deaktivieren nur ohne künftige Belegung; danach sinkt die Kapazität', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    const today = db.transaction((tx) => readHotelDate(tx));
    const stay = occupy(db, '20', today, addDaysTo(today, 3));
    expect(() => run(db, admin, (ctx) => updateRoom(ctx, roomId(db, '20'), { floor: '', beds: '', extraBedPossible: '', features: '', sortOrder: 20, active: '' }))).toThrow(
      expect.objectContaining({ messageKey: 'errors.roomHasFutureStays' }),
    );
    asSystem(db, (ctx) => releaseStay(ctx, stay));
    run(db, admin, (ctx) => updateRoom(ctx, roomId(db, '20'), { floor: '', beds: '', extraBedPossible: '', features: '', sortOrder: 20, active: '' }));
    expect(asSystem(db, (ctx) => activeRoomCount(ctx.tx))).toBe(39);
    expect(messageOf(() => occupy(db, '20', '2026-12-01', '2026-12-02'))).toBe('errors.roomInactive');
  });

  it('Kategorien anlegen und ändern, Code eindeutig', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    const cat = run(db, admin, (ctx) => createCategory(ctx, { code: 'fam', name: 'Familienzimmer', defaultOccupancy: 4, sortOrder: 5 }));
    expect(cat.code).toBe('FAM');
    expect(() => run(db, admin, (ctx) => createCategory(ctx, { code: 'DZ', name: 'x', defaultOccupancy: 2, sortOrder: 1 }))).toThrow(ValidationError);
    const off = run(db, admin, (ctx) => updateCategory(ctx, cat.id, { code: 'FAM', name: 'Familienzimmer', defaultOccupancy: 4, sortOrder: 5, active: 'false' }));
    expect(off.active).toBe(false);
  });
});
