import { describe, expect, it } from 'vitest';
import { applyBp, centsToInput, formatCents, parseEuro, parsePercent } from './money';
import { addDaysTo, daysInclusive, isDay, nightsOf, weekdayBit, weekdayIndex } from './time/days';
import { easterSunday, holidaysBetween, holidaysNrw } from './time/holidays';

describe('Geld', () => {
  it('liest deutsche und englische Schreibweisen in Cent', () => {
    expect(parseEuro('89,50')).toBe(8950);
    expect(parseEuro('89.5')).toBe(8950);
    expect(parseEuro('1.234,56 €')).toBe(123456);
    expect(parseEuro('109')).toBe(10900);
    expect(parseEuro('0,05')).toBe(5);
    expect(parseEuro('-12,30')).toBe(-1230);
    expect(parseEuro('12,345')).toBeNull();
    expect(parseEuro('abc')).toBeNull();
    expect(parseEuro('')).toBeNull();
  });

  it('formatiert Beträge', () => {
    expect(formatCents(123456).replace(/ /g, ' ')).toBe('1.234,56 €');
    expect(centsToInput(123456)).toBe('1234,56');
    expect(centsToInput(null)).toBe('');
  });

  it('rundet Anteile kaufmännisch', () => {
    expect(applyBp(10000, 1500)).toBe(1500);
    expect(applyBp(333, 5000)).toBe(167); // 166,5 → 167
    expect(applyBp(331, 5000)).toBe(166); // 165,5 → 166
    expect(applyBp(-333, 5000)).toBe(-167);
    expect(applyBp(1899, 8500)).toBe(1614); // 1614,15
  });

  it('liest Prozente als Basispunkte', () => {
    expect(parsePercent('7')).toBe(700);
    expect(parsePercent('19 %')).toBe(1900);
    expect(parsePercent('7,5')).toBe(750);
    expect(parsePercent('x')).toBeNull();
  });
});

describe('Tage', () => {
  it('Nächte ohne Abreisetag, über Monats- und Jahreswechsel', () => {
    expect(nightsOf('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(nightsOf('2026-02-28', '2026-03-01')).toEqual(['2026-02-28']);
    expect(nightsOf('2026-12-01', '2026-12-01')).toEqual([]);
    expect(daysInclusive('2026-12-01', '2026-12-03')).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(addDaysTo('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('Wochentage und Masken', () => {
    expect(weekdayIndex('2026-11-30')).toBe(0); // Montag
    expect(weekdayIndex('2026-12-06')).toBe(6); // Sonntag
    expect(weekdayBit('2026-12-04')).toBe(16); // Freitag
  });

  it('prüft Kalendertage', () => {
    expect(isDay('2026-02-29')).toBe(false);
    expect(isDay('2028-02-29')).toBe(true);
    expect(isDay('2026-1-1')).toBe(false);
  });
});

describe('Feiertage NRW', () => {
  it('Ostern', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2024)).toBe('2024-03-31');
  });

  it('2026 vollständig', () => {
    expect([...holidaysNrw(2026).keys()]).toEqual([
      '2026-01-01', '2026-04-03', '2026-04-05', '2026-04-06', '2026-05-01', '2026-05-14',
      '2026-05-24', '2026-05-25', '2026-06-04', '2026-10-03', '2026-11-01', '2026-12-25', '2026-12-26',
    ]);
  });

  it('2027 Fronleichnam und Bereich über den Jahreswechsel', () => {
    expect(holidaysNrw(2027).get('2027-05-27')).toBe('Fronleichnam');
    expect(holidaysBetween('2026-12-20', '2027-01-05')).toEqual({
      '2026-12-25': '1. Weihnachtstag',
      '2026-12-26': '2. Weihnachtstag',
      '2027-01-01': 'Neujahr',
    });
  });
});
