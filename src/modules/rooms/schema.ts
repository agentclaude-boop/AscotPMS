import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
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
  },
  (t) => [uniqueIndex('room_categories_code_uq').on(t.code)],
);

export type RoomRow = typeof rooms.$inferSelect;
export type RoomCategoryRow = typeof roomCategories.$inferSelect;
