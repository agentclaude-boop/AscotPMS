import { addDaysTo } from './days';

/** Ostersonntag nach Gauß/Meeus (gregorianisch). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Gesetzliche Feiertage in Nordrhein-Westfalen (D-069). */
export function holidaysNrw(year: number): Map<string, string> {
  const easter = easterSunday(year);
  const y = String(year);
  const entries: [string, string][] = [
    [`${y}-01-01`, 'Neujahr'],
    [addDaysTo(easter, -2), 'Karfreitag'],
    [easter, 'Ostersonntag'],
    [addDaysTo(easter, 1), 'Ostermontag'],
    [`${y}-05-01`, 'Tag der Arbeit'],
    [addDaysTo(easter, 39), 'Christi Himmelfahrt'],
    [addDaysTo(easter, 49), 'Pfingstsonntag'],
    [addDaysTo(easter, 50), 'Pfingstmontag'],
    [addDaysTo(easter, 60), 'Fronleichnam'],
    [`${y}-10-03`, 'Tag der Deutschen Einheit'],
    [`${y}-11-01`, 'Allerheiligen'],
    [`${y}-12-25`, '1. Weihnachtstag'],
    [`${y}-12-26`, '2. Weihnachtstag'],
  ];
  return new Map(entries.sort(([a], [b]) => a.localeCompare(b)));
}

/** Feiertage im Bereich von from bis to (einschließlich). */
export function holidaysBetween(from: string, to: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
    for (const [day, name] of holidaysNrw(year)) if (day >= from && day <= to) result[day] = name;
  }
  return result;
}
