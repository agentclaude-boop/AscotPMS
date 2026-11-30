/** Zeitzone des Hotels. Zeiten werden in UTC gespeichert, angezeigt wird Ortszeit. */
export const HOTEL_TIME_ZONE = 'Europe/Berlin';

export type Clock = () => Date;
export const systemClock: Clock = () => new Date();

export function toIso(date: Date): string {
  return date.toISOString();
}

/** Kalendertag (YYYY-MM-DD) in Hotel-Ortszeit. */
export function localDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: HOTEL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Uhrzeit (HH:mm) in Hotel-Ortszeit. */
export function localTime(date: Date): string {
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: HOTEL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

/** Zeitstempel für Dateinamen in Ortszeit: 2026-11-30_030000 */
export function fileStamp(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: HOTEL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}_${get('hour')}${get('minute')}${get('second')}`;
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: HOTEL_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso));
}

/** YYYY-MM-DD → TT.MM.JJJJ */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-');
  return `${d}.${m}.${y}`;
}

/**
 * Beginn eines Kalendertags in Hotel-Ortszeit als UTC-Zeitpunkt (für Filter nach Tag).
 * Berücksichtigt Sommer- und Winterzeit.
 */
export function zonedDayStartUtc(day: string): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  // Abstand zwischen Ortszeit und UTC zu diesem Zeitpunkt bestimmen und abziehen.
  const offsetAt = (instant: number) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: HOTEL_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(instant));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - instant;
  };
  let result = guess - offsetAt(guess);
  result = guess - offsetAt(result);
  return new Date(result);
}

export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
