import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { baseColumns } from '@/lib/db/columns';
import { companies } from '@/modules/guests';
import { roomCategories } from '@/modules/rooms';

export const PRICELIST_KINDS = ['standard', 'company', 'event'] as const;
export const FEE_RULES = ['none', 'first_night', 'percent'] as const;

/**
 * Preisliste (SPEC 5/6.2). Gültigkeit von valid_from bis valid_to (einschließlich, leer = offen).
 * Stornoregel (D-062): kostenfrei bis free_cancel_days Tage vor Anreise, danach late_cancel_rule.
 */
export const pricelists = sqliteTable(
  'pricelists',
  {
    ...baseColumns(),
    name: text('name').notNull(),
    kind: text('kind', { enum: PRICELIST_KINDS }).notNull(),
    companyId: text('company_id').references(() => companies.id),
    validFrom: text('valid_from').notNull(),
    validTo: text('valid_to'),
    priority: integer('priority').notNull(),
    cancellationTerms: text('cancellation_terms').notNull().default(''),
    freeCancelDays: integer('free_cancel_days'),
    lateCancelRule: text('late_cancel_rule', { enum: FEE_RULES }).notNull().default('none'),
    lateCancelBp: integer('late_cancel_bp'),
    noshowRule: text('noshow_rule', { enum: FEE_RULES }).notNull().default('none'),
    noshowBp: integer('noshow_bp'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
  },
  (t) => [index('pricelists_company_idx').on(t.companyId)],
);

/** Preis je Nacht (brutto) für eine Kategorie, Zeitraum (einschließlich) und Wochentage (Maske Mo=1 … So=64). */
export const pricelistPeriods = sqliteTable(
  'pricelist_periods',
  {
    ...baseColumns(),
    pricelistId: text('pricelist_id')
      .notNull()
      .references(() => pricelists.id),
    from: text('from').notNull(),
    to: text('to').notNull(),
    weekdays: integer('weekdays').notNull(),
    categoryId: text('category_id')
      .notNull()
      .references(() => roomCategories.id),
    priceCents: integer('price_cents').notNull(),
    minStay: integer('min_stay'),
  },
  (t) => [index('pricelist_periods_list_idx').on(t.pricelistId, t.categoryId, t.from)],
);

export type PricelistRow = typeof pricelists.$inferSelect;
export type PricelistPeriodRow = typeof pricelistPeriods.$inferSelect;
export type FeeRule = (typeof FEE_RULES)[number];
