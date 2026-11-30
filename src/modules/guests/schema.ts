import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { baseColumns } from '@/lib/db/columns';

/**
 * Firmen (SPEC 5). Die Firmenpreisliste hängt an der Preisliste (pricelists.company_id),
 * damit es nur eine Quelle gibt (D-071).
 */
export const companies = sqliteTable(
  'companies',
  {
    ...baseColumns(),
    name: text('name').notNull(),
    street: text('street').notNull().default(''),
    zip: text('zip').notNull().default(''),
    city: text('city').notNull().default(''),
    country: text('country').notNull().default('DE'),
    vatId: text('vat_id').notNull().default(''),
    customerNumber: text('customer_number').notNull().default(''),
    billingEmail: text('billing_email').notNull().default(''),
    costCenter: text('cost_center').notNull().default(''),
    paymentTerms: text('payment_terms').notNull(),
    notes: text('notes').notNull().default(''),
    searchText: text('search_text').notNull(),
    legacyId: text('legacy_id'),
  },
  (t) => [index('companies_name_idx').on(t.name)],
);

/** Gäste (SPEC 5). M2 nutzt Suche und Schnellanlage; M3 ergänzt Profil, Dubletten, Kartendaten. */
export const guests = sqliteTable(
  'guests',
  {
    ...baseColumns(),
    salutation: text('salutation').notNull().default(''),
    firstName: text('first_name').notNull().default(''),
    lastName: text('last_name').notNull(),
    companyId: text('company_id').references(() => companies.id),
    street: text('street').notNull().default(''),
    zip: text('zip').notNull().default(''),
    city: text('city').notNull().default(''),
    /** Wohnsitzland (ISO-2), Pflicht für die Beherbergungsstatistik */
    country: text('country').notNull(),
    /** Staatsangehörigkeit (ISO-2), steuert den Meldeschein */
    nationality: text('nationality').notNull(),
    birthDate: text('birth_date'),
    email: text('email').notNull().default(''),
    phone: text('phone').notNull().default(''),
    language: text('language', { enum: ['de', 'en'] }).notNull().default('de'),
    notes: text('notes').notNull().default(''),
    preferences: text('preferences').notNull().default(''),
    blocked: integer('blocked', { mode: 'boolean' }).notNull().default(false),
    blockedReason: text('blocked_reason').notNull().default(''),
    /** Klein geschrieben, Umlaute aufgelöst: für die Suche */
    searchText: text('search_text').notNull(),
    legacyId: text('legacy_id'),
  },
  (t) => [index('guests_last_name_idx').on(t.lastName), index('guests_email_idx').on(t.email), index('guests_phone_idx').on(t.phone)],
);

export type GuestRow = typeof guests.$inferSelect;
export type CompanyRow = typeof companies.$inferSelect;
