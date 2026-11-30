import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { baseColumns } from '@/lib/db/columns';
import { companies, guests } from '@/modules/guests';
import { pricelists, type CancellationSnapshot } from '@/modules/pricelists';
import { roomCategories, rooms } from '@/modules/rooms';

export const RESERVATION_STATUSES = ['inquiry', 'option', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'] as const;
export const RESERVATION_SOURCES = ['direct', 'phone', 'email', 'booking_com', 'hrs', 'walk_in', 'offer', 'other'] as const;
export const RESERVATION_KINDS = ['single', 'multi', 'group'] as const;
export const PRICE_SOURCES = ['pricelist', 'manual', 'import'] as const;

export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];
export type ReservationSource = (typeof RESERVATION_SOURCES)[number];

/** Status, in denen ein Aufenthalt Zimmer bzw. Hauskapazität belegt (D-058). */
export const OCCUPYING_STATUSES: readonly ReservationStatus[] = ['option', 'confirmed', 'checked_in'];
/** Status, in denen sich Zeitraum, Zimmer und Preise noch ändern lassen (Check-in ab M4). */
export const EDITABLE_STATUSES: readonly ReservationStatus[] = ['inquiry', 'option', 'confirmed'];

/**
 * Reservierung (SPEC 5). number ist der fortlaufende Zähler, angezeigt mit Kennbuchstaben der
 * Art (D-070): E-17 / S-17 / G-17. arrival/departure = Spanne aller Aufenthalte.
 */
export const reservations = sqliteTable(
  'reservations',
  {
    ...baseColumns(),
    number: integer('number').notNull(),
    kind: text('kind', { enum: RESERVATION_KINDS }).notNull(),
    status: text('status', { enum: RESERVATION_STATUSES }).notNull(),
    guestId: text('guest_id')
      .notNull()
      .references(() => guests.id),
    companyId: text('company_id').references(() => companies.id),
    source: text('source', { enum: RESERVATION_SOURCES }).notNull(),
    externalRef: text('external_ref').notNull().default(''),
    /** letzter Tag der Option (einschließlich) */
    optionExpires: text('option_expires'),
    arrival: text('arrival').notNull(),
    departure: text('departure').notNull(),
    adults: integer('adults').notNull(),
    children: integer('children').notNull(),
    notes: text('notes').notNull().default(''),
    specialRequests: text('special_requests').notNull().default(''),
    depositCents: integer('deposit_cents').notNull().default(0),
    depositDue: text('deposit_due'),
    /** leer = Preisliste automatisch (D-060) */
    pricelistId: text('pricelist_id').references(() => pricelists.id),
    cancellationSnapshot: text('cancellation_snapshot', { mode: 'json' }).$type<CancellationSnapshot>().notNull(),
    cancelReason: text('cancel_reason').notNull().default(''),
    cancelledAt: text('cancelled_at'),
    cancellationFeeCents: integer('cancellation_fee_cents'),
    noshowFeeCents: integer('noshow_fee_cents'),
    createdFromOfferId: text('created_from_offer_id'),
    legacyId: text('legacy_id'),
  },
  (t) => [
    uniqueIndex('reservations_number_uq').on(t.number),
    index('reservations_status_idx').on(t.status),
    index('reservations_arrival_idx').on(t.arrival),
    index('reservations_guest_idx').on(t.guestId),
    index('reservations_external_ref_idx').on(t.externalRef),
  ],
);

/** Ein Zimmer innerhalb einer Reservierung. room_id leer = nicht zugeteilt (D-057). */
export const stays = sqliteTable(
  'stays',
  {
    ...baseColumns(),
    reservationId: text('reservation_id')
      .notNull()
      .references(() => reservations.id),
    roomId: text('room_id').references(() => rooms.id),
    categoryId: text('category_id')
      .notNull()
      .references(() => roomCategories.id),
    arrival: text('arrival').notNull(),
    departure: text('departure').notNull(),
    adults: integer('adults').notNull(),
    children: integer('children').notNull(),
    guestIds: text('guest_ids', { mode: 'json' }).$type<string[]>().notNull(),
    status: text('status', { enum: RESERVATION_STATUSES }).notNull(),
    breakfastCount: integer('breakfast_count').notNull(),
    notes: text('notes').notNull().default(''),
  },
  (t) => [
    index('stays_reservation_idx').on(t.reservationId),
    index('stays_arrival_idx').on(t.arrival),
    index('stays_departure_idx').on(t.departure),
    index('stays_room_idx').on(t.roomId),
  ],
);

/** Preis je Nacht (brutto). price_cents leer = noch kein Preis (Warnung). */
export const stayNightPrices = sqliteTable(
  'stay_night_prices',
  {
    ...baseColumns(),
    stayId: text('stay_id')
      .notNull()
      .references(() => stays.id),
    date: text('date').notNull(),
    priceCents: integer('price_cents'),
    source: text('source', { enum: PRICE_SOURCES }).notNull(),
    pricelistId: text('pricelist_id').references(() => pricelists.id),
    note: text('note').notNull().default(''),
  },
  (t) => [uniqueIndex('stay_night_prices_stay_date_uq').on(t.stayId, t.date)],
);

export type ReservationRow = typeof reservations.$inferSelect;
export type StayRow = typeof stays.$inferSelect;
export type StayNightPriceRow = typeof stayNightPrices.$inferSelect;
