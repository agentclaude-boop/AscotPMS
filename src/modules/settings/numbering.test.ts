import { describe, expect, it } from 'vitest';
import { PermissionDeniedError, ValidationError } from '@/lib/errors';
import { actorFor, asSystem, createTestDb, run, TestClock } from '@/test/helpers';
import {
  addTaxRate,
  drawNumber,
  formatNumber,
  listNumberRanges,
  parseReservationNumber,
  reservationCode,
  resolveTaxRate,
  updateNumberRange,
  updateReservationLetters,
} from './index';

describe('Nummernkreis', () => {
  it('Format mit Platzhaltern', () => {
    const d = new Date('2026-12-31T23:30:00Z'); // in Remscheid schon 2027
    expect(formatNumber('{type}-{n}', 17, d, { type: 'E' })).toBe('E-17');
    expect(formatNumber('{YYYY}-{n:5}', 42, d)).toBe('2027-00042');
    expect(formatNumber('R{YY}{n:3}', 7, d)).toBe('R27007');
  });

  it('Reservierungen beginnen bei 1 und zählen lückenlos', () => {
    const db = createTestDb();
    expect(asSystem(db, (ctx) => [drawNumber(ctx, 'reservation'), drawNumber(ctx, 'reservation'), drawNumber(ctx, 'reservation')])).toEqual([1, 2, 3]);
  });

  it('ein zurückgerollter Vorgang verbraucht keine Nummer', () => {
    const db = createTestDb();
    expect(() =>
      asSystem(db, (ctx) => {
        drawNumber(ctx, 'reservation');
        throw new Error('Abbruch');
      }),
    ).toThrow('Abbruch');
    expect(asSystem(db, (ctx) => drawNumber(ctx, 'reservation'))).toBe(1);
  });

  it('Kennbuchstaben E/S/G und Suche nach der Zahl', () => {
    const db = createTestDb();
    expect(db.transaction((tx) => [reservationCode(tx, 'single', 17), reservationCode(tx, 'multi', 17), reservationCode(tx, 'group', 3)])).toEqual(['E-17', 'S-17', 'G-3']);
    for (const input of ['E-17', 'e17', '17', ' S - 17 ', 'E-0017']) expect(parseReservationNumber(input)).toBe(17);
    expect(parseReservationNumber('Müller')).toBeNull();
  });

  it('Buchstaben und Format änderbar nur mit settings.number_ranges (Admin)', () => {
    const db = createTestDb();
    expect(() => run(db, actorFor(db, 'manager'), (ctx) => updateReservationLetters(ctx, { single: 'I', multi: 'M', group: 'G' }))).toThrow(PermissionDeniedError);
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => updateReservationLetters(ctx, { single: 'i', multi: 'm', group: 'g' }));
    run(db, admin, (ctx) => updateNumberRange(ctx, 'reservation', { format: '{type}{n:4}', nextNumber: 100 }));
    expect(db.transaction((tx) => reservationCode(tx, 'multi', 100))).toBe('M0100');
    expect(asSystem(db, (ctx) => drawNumber(ctx, 'reservation'))).toBe(100);
    expect(() => run(db, admin, (ctx) => updateReservationLetters(ctx, { single: 'X', multi: 'X', group: 'G' }))).toThrow(ValidationError);
  });

  it('die nächste Nummer kann nicht verkleinert werden', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => updateNumberRange(ctx, 'reservation', { format: '{type}-{n}', nextNumber: 50 }));
    expect(() => run(db, admin, (ctx) => updateNumberRange(ctx, 'reservation', { format: '{type}-{n}', nextNumber: 10 }))).toThrow(ValidationError);
    expect(() => run(db, admin, (ctx) => updateNumberRange(ctx, 'reservation', { format: '{type}', nextNumber: 60 }))).toThrow(ValidationError);
    expect(asSystem(db, (ctx) => listNumberRanges(ctx))[0]?.nextNumber).toBe(50);
  });
});

describe('Steuersätze', () => {
  it('Seed 7 %, 19 %, 0 % seit 2007', () => {
    const db = createTestDb();
    expect(db.transaction((tx) => [resolveTaxRate(tx, 'reduced', '2026-12-01'), resolveTaxRate(tx, 'standard', '2026-12-01'), resolveTaxRate(tx, 'zero', '2026-12-01')])).toEqual([700, 1900, 0]);
  });

  it('neuer Satz ab Datum beendet den alten am Vortag; Auflösung nach Leistungsdatum', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => addTaxRate(ctx, { code: 'standard', percentBp: '1600', validFrom: '2027-07-01', label: 'regulär 16 %' }), { now: new TestClock().now });
    expect(db.transaction((tx) => [resolveTaxRate(tx, 'standard', '2027-06-30'), resolveTaxRate(tx, 'standard', '2027-07-01')])).toEqual([1900, 1600]);
    expect(() => run(db, admin, (ctx) => addTaxRate(ctx, { code: 'standard', percentBp: 1900, validFrom: '2027-01-01', label: 'x' }))).toThrow();
  });

  it('ohne passenden Satz verständlicher Fehler', () => {
    const db = createTestDb();
    expect(() => db.transaction((tx) => resolveTaxRate(tx, 'reduced', '2000-01-01'))).toThrow(expect.objectContaining({ messageKey: 'errors.taxRateMissing' }));
  });

  it('Steuersätze ändern nur mit settings.write', () => {
    const db = createTestDb();
    expect(() => run(db, actorFor(db, 'rezeption'), (ctx) => addTaxRate(ctx, { code: 'zero', percentBp: 0, validFrom: '2030-01-01', label: 'x' }))).toThrow(PermissionDeniedError);
  });
});
