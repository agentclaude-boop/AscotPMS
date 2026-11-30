/**
 * Geldbeträge sind immer ganze Cent (CLAUDE.md). Prozente in Basispunkten: 700 = 7,00 %.
 */

/** "89,50", "89.50", "1.234,5", "89" → Cent. Ungültig → null. */
export function parseEuro(input: string): number | null {
  const raw = input.trim().replace(/\s|€/g, '');
  if (raw === '') return null;
  let normalized = raw;
  if (raw.includes(',')) normalized = raw.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const negative = normalized.startsWith('-');
  const [euros, cents = ''] = normalized.replace('-', '').split('.');
  const value = Number(euros) * 100 + Number(cents.padEnd(2, '0'));
  return negative ? -value : value;
}

const euroFormat = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const plainFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 8950 → "89,50 €" */
export function formatCents(cents: number): string {
  return euroFormat.format(cents / 100);
}

/** 8950 → "89,50" (für Eingabefelder) */
export function centsToInput(cents: number | null | undefined): string {
  return cents == null ? '' : plainFormat.format(cents / 100).replace(/\./g, '');
}

/** Kaufmännisch gerundeter Anteil: amount × bp / 10 000 (halbe Cent aufrunden, vom Betrag weg). */
export function applyBp(amountCents: number, bp: number): number {
  const sign = amountCents < 0 ? -1 : 1;
  return sign * Math.floor((Math.abs(amountCents) * bp + 5000) / 10_000);
}

/** "7" / "7,5" / "19 %" → Basispunkte. */
export function parsePercent(input: string): number | null {
  const raw = input.trim().replace(/\s|%/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  return Math.round(Number(raw) * 100);
}

export function formatBp(bp: number): string {
  return `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(bp / 100)} %`;
}
