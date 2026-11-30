import { describe, expect, it } from 'vitest';
import { addDays, fileStamp, formatDay, localDate, localTime, zonedDayStartUtc } from './index';

describe('Zeit', () => {
  it('Kalendertag und Uhrzeit in Remscheid', () => {
    expect(localDate(new Date('2026-11-30T23:30:00Z'))).toBe('2026-12-01');
    expect(localTime(new Date('2026-11-30T23:30:00Z'))).toBe('00:30');
    expect(localTime(new Date('2026-07-01T22:30:00Z'))).toBe('00:30');
  });

  it('Tagesbeginn in Ortszeit, Winter und Sommer', () => {
    expect(zonedDayStartUtc('2026-11-30').toISOString()).toBe('2026-11-29T23:00:00.000Z');
    expect(zonedDayStartUtc('2026-07-01').toISOString()).toBe('2026-06-30T22:00:00.000Z');
    // Umstellungstage
    expect(zonedDayStartUtc('2026-03-29').toISOString()).toBe('2026-03-28T23:00:00.000Z');
    expect(zonedDayStartUtc('2026-10-25').toISOString()).toBe('2026-10-24T22:00:00.000Z');
  });

  it('Dateistempel und Datumsformat', () => {
    expect(fileStamp(new Date('2026-11-30T02:00:05Z'))).toBe('2026-11-30_030005');
    expect(formatDay('2026-11-30')).toBe('30.11.2026');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
