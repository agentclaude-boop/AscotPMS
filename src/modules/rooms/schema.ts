import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { baseColumns } from '@/lib/db/columns';

/** Zimmer. Jedes Zimmer ist in jeder Kategorie belegbar: keine feste Kategorie am Zimmer. */
export const rooms = sqliteTable(
  'rooms',
  {
    ...baseColumns(),
    number: text('number').notNull(),
    floor: text('floor'),
    beds: integer('beds'),
    extraBedPossible: integer('extra_bed_possible', { mode: 'boolean' }),
    features: text('features', { mode: 'json' }).$type<string[]>().notNull(),
    sortOrder: integer('sort_order').notNull(),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
  },
  (t) => [uniqueIndex('rooms_number_uq').on(t.number)],
);

export const roomCategories = sqliteTable(
  'room_categories',
  {
    ...baseColumns(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    defaultOccupancy: integer('default_occupancy').notNull(),
    sortOrder: integer('sort_order').notNull(),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
  },
  (t) => [uniqueIndex('room_categories_code_uq').on(t.code)],
);

/**
 * Zimmersperre. from und to sind die erste und letzte gesperrte Nacht (einschließlich).
 * OOO = nicht verkaufbar (belegt room_nights), OOS = eingeschränkt (nur Warnung).
 */
export const roomBlocks = sqliteTable(
  'room_blocks',
  {
    ...baseColumns(),
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id),
    from: text('from').notNull(),
    to: text('to').notNull(),
    type: text('type', { enum: ['ooo', 'oos'] }).notNull(),
    reason: text('reason').notNull(),
    releasedAt: text('released_at'),
  },
  (t) => [index('room_blocks_room_idx').on(t.roomId, t.from)],
);

/**
 * Belegung je Nacht (D-058). Eindeutig je Zimmer und Nacht: die technische Sperre gegen
 * Doppelbelegung. Nicht zugeteilte Aufenthalte haben room_id = NULL und zählen nur gegen die
 * Hauskapazität (NULL ist in eindeutigen Indizes von SQLite und PostgreSQL immer verschieden).
 */
export const roomNights = sqliteTable(
  'room_nights',
  {
    ...baseColumns(),
    roomId: text('room_id').references(() => rooms.id),
    date: text('date').notNull(),
    stayId: text('stay_id'),
    blockId: text('block_id').references(() => roomBlocks.id),
  },
  (t) => [
    uniqueIndex('room_nights_room_date_uq').on(t.roomId, t.date),
    index('room_nights_date_idx').on(t.date),
    index('room_nights_stay_idx').on(t.stayId),
    check('room_nights_one_owner', sql`(${t.stayId} IS NULL) <> (${t.blockId} IS NULL)`),
    check('room_nights_block_has_room', sql`${t.blockId} IS NULL OR ${t.roomId} IS NOT NULL`),
  ],
);

export type RoomBlockRow = typeof roomBlocks.$inferSelect;
export type RoomNightRow = typeof roomNights.$inferSelect;
export type RoomRow = typeof rooms.$inferSelect;
export type RoomCategoryRow = typeof roomCategories.$inferSelect;
