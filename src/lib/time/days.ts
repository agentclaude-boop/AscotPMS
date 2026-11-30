/** Rechnen mit Kalendertagen (YYYY-MM-DD) ohne Zeitzonen-Fallen: alles in UTC-Mitternacht. */

const DAY_MS = 86_400_000;
export const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY_PATTERN.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function toUtc(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

export function addDaysTo(day: string, days: number): string {
  return new Date(toUtc(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Anzahl Tage von a bis b (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

/** Nächte eines Aufenthalts: Anreise bis Abreise ohne den Abreisetag. */
export function nightsOf(arrival: string, departure: string): string[] {
  const n = daysBetween(arrival, departure);
  return Array.from({ length: Math.max(0, n) }, (_, i) => addDaysTo(arrival, i));
}

/** Alle Tage von from bis to einschließlich. */
export function daysInclusive(from: string, to: string): string[] {
  return nightsOf(from, addDaysTo(to, 1));
}

/** Wochentag 0 = Montag … 6 = Sonntag. */
export function weekdayIndex(day: string): number {
  return (new Date(toUtc(day)).getUTCDay() + 6) % 7;
}

/** Bitmaske Mo = 1, Di = 2, Mi = 4, Do = 8, Fr = 16, Sa = 32, So = 64. */
export const ALL_WEEKDAYS = 127;

export function weekdayBit(day: string): number {
  return 1 << weekdayIndex(day);
}

export function maxDay(a: string, b: string): string {
  return a > b ? a : b;
}

export function minDay(a: string, b: string): string {
  return a < b ? a : b;
}

/** Überschneiden sich zwei Zeiträume mit einschließlichem Ende? */
export function rangesOverlapInclusive(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
  return aFrom <= bTo && bFrom <= aTo;
}
