import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { baseColumns } from '@/lib/db/columns';

export const ARTICLE_CATEGORIES = ['lodging', 'breakfast', 'fnb', 'parking', 'other', 'misc'] as const;
export const POSTING_RULES = ['manual', 'per_night', 'per_person_per_night'] as const;
export const TAX_CODES = ['reduced', 'standard', 'zero'] as const;

/**
 * Verkaufbare Leistung (SPEC 5). Steuer über den Code (D-063); optionale Aufteilung auf einen
 * zweiten Code mit Anteil in Basispunkten (Frühstück: 1500 = 15 % zu 19 %).
 * price_cents leer = Preis noch nicht bekannt bzw. wird beim Buchen eingegeben.
 */
export const articles = sqliteTable(
  'articles',
  {
    ...baseColumns(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    category: text('category', { enum: ARTICLE_CATEGORIES }).notNull(),
    priceCents: integer('price_cents'),
    taxCode: text('tax_code', { enum: TAX_CODES }).notNull(),
    splitTaxCode: text('split_tax_code', { enum: TAX_CODES }),
    splitBp: integer('split_bp'),
    invoiceText: text('invoice_text').notNull().default(''),
    postingRule: text('posting_rule', { enum: POSTING_RULES }).notNull(),
    freePrice: integer('free_price', { mode: 'boolean' }).notNull().default(false),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [uniqueIndex('articles_code_uq').on(t.code)],
);

export type ArticleRow = typeof articles.$inferSelect;
export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];
