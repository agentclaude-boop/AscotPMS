import { describe, expect, it } from 'vitest';
import { addDaysTo } from '@/lib/time/days';
import { createGuest } from '@/modules/guests';
import { addPeriod, createPricelist } from '@/modules/pricelists';
import { listCategories, listRooms } from '@/modules/rooms';
import { actorFor, asSystem, createTestDb, run, TEST_HOTEL_DATE } from '@/test/helpers';
import { categoryMirror, createReservation, listReservations, planData } from './index';

describe('Leistung (SPEC 9: Seiten unter 300 ms)', () => {
  it('Zimmerplan 40 Zimmer × 3 Monate mit 400 Aufenthalten', () => {
    const db = createTestDb();
    const manager = actorFor(db, 'manager');
    const rez = actorFor(db, 'rezeption');
    const cats = asSystem(db, (ctx) => listCategories(ctx));
    const list = run(db, manager, (ctx) => createPricelist(ctx, { name: 'Standard', kind: 'standard', validFrom: '2026-01-01', priority: 10 }));
    for (const c of cats) run(db, manager, (ctx) => addPeriod(ctx, list.id, { categoryId: c.id, from: '2026-01-01', to: '2028-12-31', weekdays: 127, price: '100', minStay: '' }));
    const rooms = asSystem(db, (ctx) => listRooms(ctx));
    const guest = run(db, rez, (ctx) => createGuest(ctx, { lastName: 'Last', country: 'DE', nationality: 'DE' })).id;
    // 40 Zimmer × 10 Aufenthalte à 4 Nächte, lückenlos hintereinander über ~3 Monate
    for (const room of rooms) {
      for (let i = 0; i < 10; i++) {
        const arrival = addDaysTo(TEST_HOTEL_DATE, 1 + i * 9);
        run(db, rez, (ctx) => createReservation(ctx, { guestId: guest, source: 'phone', stays: [{ roomId: room.id, categoryId: cats[i % cats.length]!.id, arrival, departure: addDaysTo(arrival, 4), adults: 2 }] }));
      }
    }
    const measure = (fn: () => unknown) => {
      fn(); // Aufwärmen
      const start = performance.now();
      fn();
      return performance.now() - start;
    };
    const plan = measure(() => asSystem(db, (ctx) => planData(ctx, TEST_HOTEL_DATE, addDaysTo(TEST_HOTEL_DATE, 91))));
    const mirror = measure(() => asSystem(db, (ctx) => categoryMirror(ctx, TEST_HOTEL_DATE, 31)));
    const listing = measure(() => asSystem(db, (ctx) => listReservations(ctx, { q: 'last' })));
    expect(asSystem(db, (ctx) => planData(ctx, TEST_HOTEL_DATE, addDaysTo(TEST_HOTEL_DATE, 91))).stays).toHaveLength(400);
    console.log(`Zimmerplan ${plan.toFixed(0)} ms · Spiegel ${mirror.toFixed(0)} ms · Liste ${listing.toFixed(0)} ms`);
    expect(plan).toBeLessThan(300);
    expect(mirror).toBeLessThan(300);
    expect(listing).toBeLessThan(300);
  }, 120_000);
});
