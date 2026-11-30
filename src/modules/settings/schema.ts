import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { baseColumns } from '@/lib/db/columns';

/** Alle Einstellungen als Schlüssel/Wert (JSON), nie im Code (CLAUDE.md). */
export const settings = sqliteTable(
  'settings',
  {
    ...baseColumns(),
    key: text('key').notNull(),
    value: text('value', { mode: 'json' }).notNull(),
  },
  (t) => [uniqueIndex('settings_key_uq').on(t.key)],
);

export const HOTEL_DATE_ROW_ID = 'hotel_date';

/** Hoteldatum: genau eine Zeile; wechselt nur durch den Tagesabschluss (ab M4). */
export const hotelDate = sqliteTable(
  'hotel_date',
  {
    ...baseColumns(),
    businessDate: text('business_date').notNull(),
    lastClosedAt: text('last_closed_at'),
    lastClosedBy: text('last_closed_by'),
  },
  (t) => [check('hotel_date_single_row', sql`${t.id} = 'hotel_date'`)],
);

export const backupRuns = sqliteTable(
  'backup_runs',
  {
    ...baseColumns(),
    startedAt: text('started_at').notNull(),
    finishedAt: text('finished_at'),
    kind: text('kind', { enum: ['schedule', 'manual', 'pre_migration'] }).notNull(),
    status: text('status', { enum: ['ok', 'failed'] }).notNull(),
    target: text('target', { enum: ['primary', 'secondary'] }).notNull(),
    filePath: text('file_path'),
    sizeBytes: integer('size_bytes'),
    sha256: text('sha256'),
    error: text('error'),
  },
  (t) => [index('backup_runs_started_idx').on(t.startedAt)],
);

export type BackupRunRow = typeof backupRuns.$inferSelect;

/**
 * Steuersätze mit Gültigkeit (D-063). Artikel verweisen auf den Code; der Prozentsatz wird
 * zum Leistungsdatum aufgelöst. Prozente in Basispunkten (700 = 7,00 %).
 */
export const taxRates = sqliteTable(
  'tax_rates',
  {
    ...baseColumns(),
    code: text('code', { enum: ['reduced', 'standard', 'zero'] }).notNull(),
    percentBp: integer('percent_bp').notNull(),
    validFrom: text('valid_from').notNull(),
    validTo: text('valid_to'),
    label: text('label').notNull(),
  },
  (t) => [index('tax_rates_code_idx').on(t.code, t.validFrom)],
);

/** Nummernkreise (D-064/D-070); Vergabe nur in einer Transaktion. */
export const numberRanges = sqliteTable(
  'number_ranges',
  {
    ...baseColumns(),
    key: text('key').notNull(),
    format: text('format').notNull(),
    nextNumber: integer('next_number').notNull(),
    yearReset: integer('year_reset', { mode: 'boolean' }).notNull().default(false),
    lastYear: integer('last_year'),
  },
  (t) => [uniqueIndex('number_ranges_key_uq').on(t.key)],
);

export type TaxRateRow = typeof taxRates.$inferSelect;
export type TaxCode = TaxRateRow['code'];
export type NumberRangeRow = typeof numberRanges.$inferSelect;
