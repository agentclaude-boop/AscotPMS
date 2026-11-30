import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { auditLog } from '@/lib/audit/schema';
import { DomainError, PermissionDeniedError, ValidationError } from '@/lib/errors';
import type { UserActor } from '@/lib/service/context';
import { createGuest } from '@/modules/guests';
import { addPeriod, createPricelist } from '@/modules/pricelists';
import { createBlock, listCategories } from '@/modules/rooms';
import { actorFor, asSystem, createTestDb, run, setHotelDate } from '@/test/helpers';
import {
  addStay,
  cancelReservation,
  cancelStay,
  categoryMirror,
  confirmReservation,
  createReservation,
  expiredOptions,
  getReservationView,
  listReservations,
  markNoShow,
  moveStay,
  planData,
  proposeCancellation,
  recalculatePrices,
  resizeStay,
  roomIdByNumber,
  setNightPrices,
  setOption,
  updateStay,
  type CreateReservationInput,
} from './index';

type Db = ReturnType<typeof createTestDb>;
const ALL = 127;

interface Ctx {
  db: Db;
  rez: UserActor;
  dz: string;
  ez: string;
  standard: string;
  guestId: string;
}

function setup(): Ctx {
  const db = createTestDb(); // Hoteldatum 30.11.2026
  const manager = actorFor(db, 'manager');
  const rez = actorFor(db, 'rezeption');
  const cats = asSystem(db, (ctx) => listCategories(ctx));
  const dz = cats.find((c) => c.code === 'DZ')!.id;
  const ez = cats.find((c) => c.code === 'EZ')!.id;
  const standard = run(db, manager, (ctx) =>
    createPricelist(ctx, { name: 'Standard', kind: 'standard', validFrom: '2026-01-01', priority: 10, freeCancelDays: 2, lateCancelRule: 'first_night', noshowRule: 'percent', noshowPercent: '50', cancellationTerms: 'Kostenfrei bis 2 Tage vorher.' }),
  ).id;
  run(db, manager, (ctx) => addPeriod(ctx, standard, { categoryId: dz, from: '2026-01-01', to: '2027-12-31', weekdays: ALL, price: '100', minStay: '' }));
  run(db, manager, (ctx) => addPeriod(ctx, standard, { categoryId: ez, from: '2026-01-01', to: '2027-12-31', weekdays: ALL, price: '80', minStay: '' }));
  const guestId = run(db, rez, (ctx) => createGuest(ctx, { firstName: 'Anna', lastName: 'Müller', country: 'DE', nationality: 'DE' })).id;
  return { db, rez, dz, ez, standard, guestId };
}

function room(c: Ctx, number: string): string {
  return c.db.transaction((tx) => roomIdByNumber(tx, number));
}

function book(c: Ctx, over: Partial<CreateReservationInput> & { room?: string | null; arrival?: string; departure?: string } = {}) {
  const { room: roomNo = '12', arrival = '2026-12-10', departure = '2026-12-13', ...rest } = over;
  return run(c.db, c.rez, (ctx) =>
    createReservation(ctx, {
      guestId: c.guestId,
      source: 'phone',
      status: 'confirmed',
      stays: [{ roomId: roomNo ? room(c, roomNo) : null, categoryId: c.dz, arrival, departure, adults: 2, breakfastCount: 2 }],
      ...rest,
    }),
  );
}

function errorKey(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error.messageKey;
    throw error;
  }
  return 'kein Fehler';
}

describe('Reservierung anlegen', () => {
  it('Nummer ab 1 mit Kennbuchstabe E, Preise aus der Preisliste, Stornobedingungen als Snapshot', () => {
    const c = setup();
    const res = book(c);
    expect(res.code).toBe('E-1');
    expect(book(c, { room: '13' }).code).toBe('E-2');
    const view = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id));
    expect(view.stays[0]?.nights.map((n) => [n.date, n.priceCents, n.source, n.pricelistName])).toEqual([
      ['2026-12-10', 10000, 'pricelist', 'Standard'],
      ['2026-12-11', 10000, 'pricelist', 'Standard'],
      ['2026-12-12', 10000, 'pricelist', 'Standard'],
    ]);
    expect(view.totalCents).toBe(30000);
    expect(view.snapshot).toMatchObject({ pricelistName: 'Standard', freeCancelDays: 2, text: 'Kostenfrei bis 2 Tage vorher.' });
  });

  it('mehrere Zimmer ergeben eine Sammelreservierung S', () => {
    const c = setup();
    const res = run(c.db, c.rez, (ctx) =>
      createReservation(ctx, {
        guestId: c.guestId,
        source: 'email',
        status: 'confirmed',
        stays: [
          { roomId: room(c, '1'), categoryId: c.dz, arrival: '2026-12-10', departure: '2026-12-12', adults: 2 },
          { roomId: room(c, '2'), categoryId: c.ez, arrival: '2026-12-10', departure: '2026-12-11', adults: 1 },
        ],
      }),
    );
    expect(res.code).toBe('S-1');
    expect(res.reservation).toMatchObject({ arrival: '2026-12-10', departure: '2026-12-12', adults: 3 });
  });

  it('Doppelbelegung desselben Zimmers ist unmöglich; der abgelehnte Vorgang verbraucht keine Nummer', () => {
    const c = setup();
    book(c);
    expect(errorKey(() => book(c, { arrival: '2026-12-12', departure: '2026-12-14' }))).toBe('errors.roomOccupied');
    expect(book(c, { arrival: '2026-12-13', departure: '2026-12-14' }).code).toBe('E-2');
  });

  it('nicht zugeteilt bucht nur die Kategorie; volles Haus wird abgelehnt', () => {
    const c = setup();
    for (let i = 0; i < 40; i++) book(c, { room: null, arrival: '2026-12-20', departure: '2026-12-21' });
    expect(errorKey(() => book(c, { room: '5', arrival: '2026-12-20', departure: '2026-12-21' }))).toBe('errors.houseFull');
  });

  it('Anfrage belegt nichts; Bestätigen belegt dann und kann scheitern', () => {
    const c = setup();
    const inquiry = book(c, { status: 'inquiry' });
    const other = book(c); // gleiches Zimmer, weil die Anfrage nichts belegt
    expect(other.code).toBe('E-2');
    expect(errorKey(() => run(c.db, c.rez, (ctx) => confirmReservation(ctx, inquiry.reservation.id)))).toBe('errors.roomOccupied');
  });

  it('Option mit Ablauf in 7 Tagen; abgelaufene Optionen erscheinen als Aufgabe', () => {
    const c = setup();
    const opt = book(c, { status: 'option' });
    expect(opt.reservation.optionExpires).toBe('2026-12-07');
    expect(c.db.transaction((tx) => expiredOptions(tx))).toHaveLength(0);
    setHotelDate(c.db, '2026-12-08');
    expect(c.db.transaction((tx) => expiredOptions(tx)).map((r) => r.id)).toEqual([opt.reservation.id]);
    // Wird nicht automatisch storniert: Zimmer bleibt belegt
    expect(errorKey(() => book(c, { arrival: '2026-12-10', departure: '2026-12-11' }))).toBe('errors.roomOccupied');
    run(c.db, c.rez, (ctx) => setOption(ctx, opt.reservation.id, '2026-12-09'));
    expect(c.db.transaction((tx) => expiredOptions(tx))).toHaveLength(0);
  });

  it('Anreise vor dem Hoteldatum wird abgelehnt', () => {
    const c = setup();
    expect(() => book(c, { arrival: '2026-11-29', departure: '2026-12-01' })).toThrow(ValidationError);
  });

  it('Schnellanlage mit neuem Gast; Firma des Gastes wird übernommen', () => {
    const c = setup();
    const res = run(c.db, c.rez, (ctx) =>
      createReservation(ctx, {
        newGuest: { firstName: 'Ben', lastName: 'Schulz', country: 'AT', nationality: 'AT' },
        source: 'walk_in',
        stays: [{ roomId: room(c, '3'), categoryId: c.ez, arrival: '2026-11-30', departure: '2026-12-01', adults: 1 }],
      }),
    );
    expect(asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).guest.lastName).toBe('Schulz');
  });

  it('OOS-Sperre und fehlender Preis sind Warnungen, keine Fehler', () => {
    const c = setup();
    run(c.db, actorFor(c.db, 'admin'), (ctx) => createBlock(ctx, { roomId: room(c, '9'), from: '2026-12-10', to: '2026-12-10', type: 'oos', reason: 'Fernseher defekt' }));
    const suite = asSystem(c.db, (ctx) => listCategories(ctx)).find((x) => x.code === 'SUITE')!.id;
    const res = run(c.db, c.rez, (ctx) =>
      createReservation(ctx, { guestId: c.guestId, source: 'phone', stays: [{ roomId: room(c, '9'), categoryId: suite, arrival: '2026-12-10', departure: '2026-12-12', adults: 2 }] }),
    );
    expect(res.warnings).toEqual([
      { kind: 'oos', room: '9', reason: 'Fernseher defekt', from: '2026-12-10', to: '2026-12-10' },
      { kind: 'no_price', dates: ['2026-12-10', '2026-12-11'] },
    ]);
  });

  it('nur mit reservations.write; abgelehnt bleibt nichts zurück', () => {
    const c = setup();
    for (const login of ['hk', 'buchhaltung']) {
      const actor = actorFor(c.db, login);
      expect(() => run(c.db, actor, (ctx) => createReservation(ctx, { guestId: c.guestId, source: 'phone', stays: [{ roomId: null, categoryId: c.dz, arrival: '2026-12-10', departure: '2026-12-11', adults: 1 }] }))).toThrow(PermissionDeniedError);
    }
    expect(asSystem(c.db, (ctx) => listReservations(ctx))).toHaveLength(0);
  });
});

describe('Verschieben und Verlängern', () => {
  it('per Maus auf anderes Zimmer und anderen Tag: Länge bleibt, Audit mit Vorher/Nachher', () => {
    const c = setup();
    const res = book(c);
    const stayId = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).stays[0]!.id;
    run(c.db, c.rez, (ctx) => moveStay(ctx, stayId, { roomId: room(c, '20'), arrival: '2026-12-15' }));
    const view = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id));
    expect(view.stays[0]).toMatchObject({ roomNumber: '20', arrival: '2026-12-15', departure: '2026-12-18' });
    expect(view.reservation).toMatchObject({ arrival: '2026-12-15', departure: '2026-12-18' });
    const entry = c.db.select().from(auditLog).where(eq(auditLog.entityId, stayId)).all().find((a) => a.action === 'move_stay')!;
    expect(entry.before).toMatchObject({ room: '12', arrival: '2026-12-10', reservation: 'E-1' });
    expect(entry.after).toMatchObject({ room: '20', arrival: '2026-12-15' });
    // Altes Zimmer ist wieder frei
    expect(book(c, { room: '12' }).code).toBe('E-2');
  });

  it('Verschieben auf belegtes Zimmer scheitert, alles bleibt wie vorher', () => {
    const c = setup();
    const a = book(c, { room: '1' });
    book(c, { room: '2' });
    const stayId = asSystem(c.db, (ctx) => getReservationView(ctx, a.reservation.id)).stays[0]!.id;
    expect(errorKey(() => run(c.db, c.rez, (ctx) => moveStay(ctx, stayId, { roomId: room(c, '2'), arrival: '2026-12-11' })))).toBe('errors.roomOccupied');
    expect(asSystem(c.db, (ctx) => getReservationView(ctx, a.reservation.id)).stays[0]).toMatchObject({ roomNumber: '1', arrival: '2026-12-10' });
    expect(c.db.select().from(auditLog).all().filter((x) => x.action === 'move_stay')).toHaveLength(0);
  });

  it('Verlängern: neue Nacht aus der Preisliste, von Hand gesetzte Preise bleiben', () => {
    const c = setup();
    const res = book(c);
    const stayId = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).stays[0]!.id;
    run(c.db, c.rez, (ctx) => setNightPrices(ctx, stayId, [{ date: '2026-12-11', priceCents: 7500 }]));
    run(c.db, c.rez, (ctx) => resizeStay(ctx, stayId, { arrival: '2026-12-10', departure: '2026-12-15' }));
    const nights = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).stays[0]!.nights;
    expect(nights.map((n) => [n.date, n.priceCents, n.source])).toEqual([
      ['2026-12-10', 10000, 'pricelist'],
      ['2026-12-11', 7500, 'manual'],
      ['2026-12-12', 10000, 'pricelist'],
      ['2026-12-13', 10000, 'pricelist'],
      ['2026-12-14', 10000, 'pricelist'],
    ]);
    // „Preise neu berechnen“ überschreibt auch die von Hand gesetzten
    run(c.db, c.rez, (ctx) => recalculatePrices(ctx, res.reservation.id));
    expect(asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).totalCents).toBe(50000);
  });

  it('Verkürzen gibt die Nacht frei', () => {
    const c = setup();
    const res = book(c);
    const stayId = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).stays[0]!.id;
    run(c.db, c.rez, (ctx) => resizeStay(ctx, stayId, { arrival: '2026-12-10', departure: '2026-12-12' }));
    expect(book(c, { arrival: '2026-12-12', departure: '2026-12-13' }).code).toBe('E-2');
  });

  it('nicht zugeteilt → Zimmer zuteilen; Kategorie ändern rechnet den Preis neu', () => {
    const c = setup();
    const res = book(c, { room: null });
    const stayId = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).stays[0]!.id;
    run(c.db, c.rez, (ctx) => updateStay(ctx, stayId, { roomId: room(c, '7'), categoryId: c.ez }));
    const view = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id));
    expect(view.stays[0]).toMatchObject({ roomNumber: '7', categoryCode: 'EZ' });
    expect(view.totalCents).toBe(24000);
  });

  it('zweites Zimmer hinzufügen macht aus E eine S, Stornieren eines Zimmers wieder E', () => {
    const c = setup();
    const res = book(c);
    expect(run(c.db, c.rez, (ctx) => addStay(ctx, res.reservation.id, { roomId: room(c, '14'), categoryId: c.ez, arrival: '2026-12-10', departure: '2026-12-11', adults: 1 })).code).toBe('S-1');
    const second = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).stays.find((s) => s.roomNumber === '14')!;
    expect(run(c.db, c.rez, (ctx) => cancelStay(ctx, second.id)).code).toBe('E-1');
    const only = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).stays.find((s) => s.roomNumber === '12')!;
    expect(errorKey(() => run(c.db, c.rez, (ctx) => cancelStay(ctx, only.id)))).toBe('errors.lastStay');
  });
});

describe('Storno und No-Show', () => {
  it('Storno frei bis 2 Tage vorher, danach erste Nacht; Zimmer werden frei', () => {
    const c = setup();
    const res = book(c); // Anreise 10.12., Hoteldatum 30.11.
    expect(asSystem(c.db, (ctx) => proposeCancellation(ctx, res.reservation.id))).toMatchObject({ feeCents: 0, daysBeforeArrival: 10 });
    setHotelDate(c.db, '2026-12-09');
    expect(asSystem(c.db, (ctx) => proposeCancellation(ctx, res.reservation.id)).feeCents).toBe(10000);
    expect(() => run(c.db, c.rez, (ctx) => cancelReservation(ctx, res.reservation.id, { reason: ' ' }))).toThrow(ValidationError);
    const cancelled = run(c.db, c.rez, (ctx) => cancelReservation(ctx, res.reservation.id, { reason: 'Termin verschoben', feeCents: 5000 }));
    expect(cancelled.reservation).toMatchObject({ status: 'cancelled', cancelReason: 'Termin verschoben', cancellationFeeCents: 5000 });
    expect(book(c).code).toBe('E-2');
    expect(errorKey(() => run(c.db, c.rez, (ctx) => cancelReservation(ctx, res.reservation.id, { reason: 'x' })))).toBe('errors.statusTransition');
  });

  it('No-Show erst ab dem Anreisetag, Gebühr 50 %; nur bei bestätigten', () => {
    const c = setup();
    const res = book(c);
    expect(errorKey(() => run(c.db, c.rez, (ctx) => markNoShow(ctx, res.reservation.id)))).toBe('errors.noShowTooEarly');
    setHotelDate(c.db, '2026-12-10');
    const ns = run(c.db, c.rez, (ctx) => markNoShow(ctx, res.reservation.id));
    expect(ns.reservation).toMatchObject({ status: 'no_show', noshowFeeCents: 15000 });
    const opt = book(c, { status: 'option', room: '30' });
    expect(errorKey(() => run(c.db, c.rez, (ctx) => markNoShow(ctx, opt.reservation.id)))).toBe('errors.statusTransition');
  });

  it('stornierte Reservierung kann nicht mehr verschoben werden', () => {
    const c = setup();
    const res = book(c);
    const stayId = asSystem(c.db, (ctx) => getReservationView(ctx, res.reservation.id)).stays[0]!.id;
    run(c.db, c.rez, (ctx) => cancelReservation(ctx, res.reservation.id, { reason: 'x' }));
    expect(errorKey(() => run(c.db, c.rez, (ctx) => moveStay(ctx, stayId, { roomId: room(c, '1'), arrival: '2026-12-10' })))).toBe('errors.reservationNotEditable');
  });
});

describe('Listen, Zimmerplan, Kategoriespiegel', () => {
  it('Suche nach Nummer mit und ohne Buchstabe, Name ohne Umlaut, Portal-Nummer', () => {
    const c = setup();
    book(c, { externalRef: 'BK-4711' });
    for (const q of ['E-1', '1', 'mueller', 'Anna Müller', 'BK-4711']) {
      expect(asSystem(c.db, (ctx) => listReservations(ctx, { q })).map((r) => r.code), q).toEqual(['E-1']);
    }
    expect(asSystem(c.db, (ctx) => listReservations(ctx, { q: 'Schmidt' }))).toEqual([]);
  });

  it('Zimmerplan liefert nur den sichtbaren Zeitraum, ohne Stornos', () => {
    const c = setup();
    book(c, { arrival: '2026-12-10', departure: '2026-12-12' });
    const gone = book(c, { room: '13', arrival: '2026-12-10', departure: '2026-12-12' });
    run(c.db, c.rez, (ctx) => cancelReservation(ctx, gone.reservation.id, { reason: 'x' }));
    book(c, { room: '14', arrival: '2027-01-10', departure: '2027-01-12' });
    const plan = asSystem(c.db, (ctx) => planData(ctx, '2026-12-01', '2026-12-31'));
    expect(plan.stays.map((s) => [s.code, s.guestName, s.totalCents])).toEqual([['E-1', 'Müller, Anna', 20000]]);
    expect(plan.rooms).toHaveLength(40);
    expect(plan.holidays['2026-12-25']).toBe('1. Weihnachtstag');
  });

  it('Kategoriespiegel gegen Handrechnung', () => {
    const c = setup();
    book(c, { room: '1', arrival: '2026-12-10', departure: '2026-12-12' }); // DZ 10., 11.
    book(c, { room: null, arrival: '2026-12-11', departure: '2026-12-12' }); // DZ nicht zugeteilt 11.
    book(c, { room: '2', status: 'inquiry', arrival: '2026-12-10', departure: '2026-12-11' }); // Anfrage
    run(c.db, actorFor(c.db, 'admin'), (ctx) => createBlock(ctx, { roomId: room(c, '3'), from: '2026-12-11', to: '2026-12-11', type: 'ooo', reason: 'x' }));
    const m = asSystem(c.db, (ctx) => categoryMirror(ctx, '2026-12-10', 3));
    expect(m.days).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
    expect(m.usage.map((u) => u.free)).toEqual([39, 37, 40]);
    expect(m.categories.find((x) => x.code === 'DZ')?.booked).toEqual([1, 2, 0]);
    expect(m.unassigned).toEqual([0, 1, 0]);
    expect(m.inquiries).toEqual([1, 0, 0]);
  });
});
