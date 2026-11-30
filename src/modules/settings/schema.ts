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
