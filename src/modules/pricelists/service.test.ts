import { describe, expect, it } from 'vitest';
import { DomainError, PermissionDeniedError, ValidationError } from '@/lib/errors';
import { nightsOf } from '@/lib/time/days';
import { createCompany } from '@/modules/guests';
import { listCategories } from '@/modules/rooms';
import { actorFor, asSystem, createTestDb, run } from '@/test/helpers';
import {
  addPeriod,
  calendarPrices,
  cancellationSnapshot,
  copyPricelist,
  createPricelist,
  getPricelist,
  proposeCancellationFee,
  proposeNoShowFee,
  resolveNightPrices,
  setPrices,
  updatePricelist,
} from './index';

type Db = ReturnType<typeof createTestDb>;
const MO_DO = 1 | 2 | 4 | 8;
const FR_SO = 16 | 32 | 64;
const ALL = 127;

function cat(db: Db, code: string): string {
  return asSystem(db, (ctx) => listCategories(ctx)).find((c) => c.code === code)!.id;
}

function setup() {
  const db = createTestDb();
  const manager = actorFor(db, 'manager');
  const standard = run(db, manager, (ctx) =>
    createPricelist(ctx, { name: 'Standard 2026/27', kind: 'standard', validFrom: '2026-01-01', validTo: '2027-12-31', priority: 10, freeCancelDays: '2', lateCancelRule: 'first_night', noshowRule: 'percent', noshowPercent: '80', cancellationTerms: 'Kostenfrei bis 2 Tage vor Anreise.' }),
  );
  run(db, manager, (ctx) => addPeriod(ctx, standard.id, { categoryId: cat(db, 'DZ'), from: '2026-01-01', to: '2027-12-31', weekdays: MO_DO, price: '109,00', minStay: '' }));
  run(db, manager, (ctx) => addPeriod(ctx, standard.id, { categoryId: cat(db, 'DZ'), from: '2026-01-01', to: '2027-12-31', weekdays: FR_SO, price: '99,00', minStay: '' }));
  run(db, manager, (ctx) => addPeriod(ctx, standard.id, { categoryId: cat(db, 'EZ'), from: '2026-01-01', to: '2027-12-31', weekdays: ALL, price: '89', minStay: '' }));
  return { db, manager, standard };
}

function prices(db: Db, input: { category: string; arrival: string; departure: string; companyId?: string | null; pricelistId?: string | null }) {
  return db.transaction((tx) =>
    resolveNightPrices(tx, { categoryId: cat(db, input.category), companyId: input.companyId ?? null, pricelistId: input.pricelistId ?? null, nights: nightsOf(input.arrival, input.departure) }),
  );
}

describe('Preisauflösung je Nacht', () => {
  it('Wochentage: Mo–Do 109 €, Fr–So 99 €', () => {
    const { db } = setup();
    // Do 3.12. bis Mo 7.12.: Do, Fr, Sa, So
    expect(prices(db, { category: 'DZ', arrival: '2026-12-03', departure: '2026-12-07' }).map((p) => p.priceCents)).toEqual([10900, 9900, 9900, 9900]);
  });

  it('Messewoche mit höherer Priorität schlägt Standard nur in ihren Nächten', () => {
    const { db, manager, standard } = setup();
    const fair = run(db, manager, (ctx) => createPricelist(ctx, { name: 'Messe Dezember', kind: 'event', validFrom: '2026-12-08', validTo: '2026-12-10', priority: 50 }));
    run(db, manager, (ctx) => addPeriod(ctx, fair.id, { categoryId: cat(db, 'DZ'), from: '2026-12-08', to: '2026-12-10', weekdays: ALL, price: '189', minStay: '' }));
    const result = prices(db, { category: 'DZ', arrival: '2026-12-07', departure: '2026-12-12' });
    expect(result.map((p) => [p.date, p.priceCents, p.pricelistId === fair.id ? 'messe' : p.pricelistId === standard.id ? 'standard' : '-'])).toEqual([
      ['2026-12-07', 10900, 'standard'],
      ['2026-12-08', 18900, 'messe'],
      ['2026-12-09', 18900, 'messe'],
      ['2026-12-10', 18900, 'messe'],
      ['2026-12-11', 9900, 'standard'],
    ]);
  });

  it('Messe ohne Preis für eine Kategorie fällt auf Standard zurück', () => {
    const { db, manager } = setup();
    const fair = run(db, manager, (ctx) => createPricelist(ctx, { name: 'Messe', kind: 'event', validFrom: '2026-12-08', validTo: '2026-12-10', priority: 50 }));
    run(db, manager, (ctx) => addPeriod(ctx, fair.id, { categoryId: cat(db, 'DZ'), from: '2026-12-08', to: '2026-12-10', weekdays: ALL, price: '189', minStay: '' }));
    expect(prices(db, { category: 'EZ', arrival: '2026-12-08', departure: '2026-12-09' })[0]?.priceCents).toBe(8900);
  });

  it('Firmenpreisliste gilt nur für ihre Firma', () => {
    const { db, manager } = setup();
    const muster = run(db, manager, (ctx) => createCompany(ctx, { name: 'Muster GmbH' }));
    const other = run(db, manager, (ctx) => createCompany(ctx, { name: 'Andere AG' }));
    const firm = run(db, manager, (ctx) => createPricelist(ctx, { name: 'Muster GmbH', kind: 'company', companyId: muster.id, validFrom: '2026-01-01', priority: 30 }));
    run(db, manager, (ctx) => addPeriod(ctx, firm.id, { categoryId: cat(db, 'DZ'), from: '2026-01-01', to: '2027-12-31', weekdays: ALL, price: '85', minStay: '' }));
    expect(prices(db, { category: 'DZ', arrival: '2026-12-03', departure: '2026-12-04', companyId: muster.id })[0]?.priceCents).toBe(8500);
    expect(prices(db, { category: 'DZ', arrival: '2026-12-03', departure: '2026-12-04', companyId: other.id })[0]?.priceCents).toBe(10900);
    expect(prices(db, { category: 'DZ', arrival: '2026-12-03', departure: '2026-12-04' })[0]?.priceCents).toBe(10900);
  });

  it('fest gewählte Liste wird nicht von einer Messe überschrieben', () => {
    const { db, manager, standard } = setup();
    const fair = run(db, manager, (ctx) => createPricelist(ctx, { name: 'Messe', kind: 'event', validFrom: '2026-12-08', validTo: '2026-12-10', priority: 50 }));
    run(db, manager, (ctx) => addPeriod(ctx, fair.id, { categoryId: cat(db, 'DZ'), from: '2026-12-08', to: '2026-12-10', weekdays: ALL, price: '189', minStay: '' }));
    expect(prices(db, { category: 'DZ', arrival: '2026-12-08', departure: '2026-12-09', pricelistId: standard.id })[0]?.priceCents).toBe(10900);
  });

  it('Mindestaufenthalt: kürzerer Aufenthalt nimmt die nächste passende Liste', () => {
    const { db, manager } = setup();
    const longStay = run(db, manager, (ctx) => createPricelist(ctx, { name: 'Langzeit', kind: 'standard', validFrom: '2026-01-01', priority: 20 }));
    run(db, manager, (ctx) => addPeriod(ctx, longStay.id, { categoryId: cat(db, 'DZ'), from: '2026-01-01', to: '2027-12-31', weekdays: ALL, price: '79', minStay: '7' }));
    expect(prices(db, { category: 'DZ', arrival: '2026-12-01', departure: '2026-12-03' })[0]?.priceCents).toBe(10900);
    expect(prices(db, { category: 'DZ', arrival: '2026-12-01', departure: '2026-12-08' })[0]?.priceCents).toBe(7900);
  });

  it('außerhalb der Gültigkeit, inaktiv oder ohne Periode: kein Preis', () => {
    const { db, manager, standard } = setup();
    expect(prices(db, { category: 'SUITE', arrival: '2026-12-01', departure: '2026-12-02' })[0]).toMatchObject({ priceCents: null, pricelistId: null });
    expect(prices(db, { category: 'DZ', arrival: '2028-01-01', departure: '2028-01-02' })[0]?.priceCents).toBeNull();
    run(db, manager, (ctx) => updatePricelist(ctx, standard.id, { ...getPricelist(ctxOf(db), standard.id), validTo: '2027-12-31', freeCancelDays: '2', noshowPercent: '80', active: 'false' }));
    expect(prices(db, { category: 'DZ', arrival: '2026-12-01', departure: '2026-12-02' })[0]?.priceCents).toBeNull();
  });

  it('über den Jahreswechsel', () => {
    const { db } = setup();
    expect(prices(db, { category: 'EZ', arrival: '2026-12-30', departure: '2027-01-02' }).map((p) => p.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });
});

function ctxOf(db: Db) {
  return { tx: db, actor: { kind: 'system' as const, name: 't' }, ip: null, now: () => new Date(), events: { emit() {} } } as never;
}

describe('Perioden und Massenänderung', () => {
  it('überlappende Perioden derselben Kategorie und Wochentage werden abgelehnt', () => {
    const { db, manager, standard } = setup();
    expect(() => run(db, manager, (ctx) => addPeriod(ctx, standard.id, { categoryId: cat(db, 'DZ'), from: '2026-06-01', to: '2026-06-30', weekdays: 1, price: '1', minStay: '' }))).toThrow(DomainError);
  });

  it('Massenänderung teilt bestehende Perioden und lässt den Rest unverändert', () => {
    const { db, manager, standard } = setup();
    // Sommer: Fr–So 129 € für DZ und EZ
    run(db, manager, (ctx) => setPrices(ctx, standard.id, { from: '2027-07-01', to: '2027-08-31', weekdays: FR_SO, categoryIds: [cat(db, 'DZ'), cat(db, 'EZ')], price: '129' }));
    const fri = (day: string, category = 'DZ') => prices(db, { category, arrival: day, departure: `${day.slice(0, 8)}${String(Number(day.slice(8)) + 1).padStart(2, '0')}` })[0]?.priceCents;
    expect(fri('2027-07-02')).toBe(12900); // Freitag im Sommer
    expect(fri('2027-07-05')).toBe(10900); // Montag im Sommer unverändert
    expect(fri('2027-06-25')).toBe(9900); // Freitag davor
    expect(fri('2027-09-03')).toBe(9900); // Freitag danach
    expect(fri('2027-07-05', 'EZ')).toBe(8900); // EZ Montag: übrige Wochentage bleiben
    expect(fri('2027-07-03', 'EZ')).toBe(12900);
    // Keine Überschneidung übrig: jede Nacht hat genau einen Preis aus der Liste
    const list = getPricelist(ctxOf(db), standard.id);
    for (const p of list.periods) {
      const others = list.periods.filter((q) => q.id !== p.id && q.categoryId === p.categoryId && (q.weekdays & p.weekdays) !== 0 && q.from <= p.to && p.from <= q.to);
      expect(others).toEqual([]);
    }
  });

  it('Kalender zeigt die Preise der Liste je Tag', () => {
    const { db, standard } = setup();
    const feb = asSystem(db, (ctx) => calendarPrices(ctx, standard.id, cat(db, 'DZ'), '2027-02'));
    expect(feb).toHaveLength(28);
    expect(feb[0]).toMatchObject({ date: '2027-02-01', priceCents: 10900 });
    expect(feb[5]).toMatchObject({ date: '2027-02-06', priceCents: 9900 });
  });

  it('Kopie übernimmt die Perioden und ist zunächst inaktiv', () => {
    const { db, manager, standard } = setup();
    const copy = run(db, manager, (ctx) => copyPricelist(ctx, standard.id, 'Standard 2028'));
    const view = getPricelist(ctxOf(db), copy.id);
    expect(view.active).toBe(false);
    expect(view.periods).toHaveLength(3);
  });

  it('Kopf prüfen: Firmenliste braucht Firma, Prozent bei Prozentregel', () => {
    const { db, manager } = setup();
    try {
      run(db, manager, (ctx) => createPricelist(ctx, { name: 'X', kind: 'company', validFrom: '2026-01-01', validTo: '2025-01-01', priority: 1, noshowRule: 'percent' }));
      throw new Error('erwartet');
    } catch (error) {
      expect((error as ValidationError).fieldErrors).toEqual({ validTo: 'errors.validTo', companyId: 'errors.companyRequired', noshowPercent: 'errors.percent' });
    }
  });

  it('nur mit pricelists.write', () => {
    const { db, standard } = setup();
    expect(() => run(db, actorFor(db, 'rezeption'), (ctx) => setPrices(ctx, standard.id, { from: '2027-01-01', to: '2027-01-02', weekdays: ALL, categoryIds: [cat(db, 'DZ')], price: '1' }))).toThrow(PermissionDeniedError);
  });
});

describe('Storno- und No-Show-Gebühr', () => {
  it('kostenfrei bis 2 Tage vor Anreise, danach erste Nacht; No-Show 80 %', () => {
    const { db, standard } = setup();
    const snap = db.transaction((tx) => cancellationSnapshot(tx, standard.id));
    const basis = { arrival: '2026-12-10', firstNightCents: 10900, totalCents: 10900 + 9900 + 9900 };
    expect(proposeCancellationFee(snap, basis, '2026-12-07')).toBe(0);
    expect(proposeCancellationFee(snap, basis, '2026-12-08')).toBe(0);
    expect(proposeCancellationFee(snap, basis, '2026-12-09')).toBe(10900);
    expect(proposeCancellationFee(snap, basis, '2026-12-10')).toBe(10900);
    expect(proposeNoShowFee(snap, basis)).toBe(24560); // 80 % von 307,00 €
    expect(snap.text).toBe('Kostenfrei bis 2 Tage vor Anreise.');
  });

  it('Prozentregel rundet kaufmännisch; ohne Regel keine Gebühr', () => {
    const snap = { pricelistId: 'x', pricelistName: 'x', text: '', freeCancelDays: null, lateCancelRule: 'percent' as const, lateCancelBp: 3333, noshowRule: 'none' as const, noshowBp: null };
    expect(proposeCancellationFee(snap, { arrival: '2026-12-10', firstNightCents: 0, totalCents: 10050 }, '2026-12-01')).toBe(3350); // 3349,665 → 3350
    expect(proposeNoShowFee(snap, { arrival: '2026-12-10', firstNightCents: 100, totalCents: 100 })).toBe(0);
  });
});
