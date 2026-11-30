import { eq } from 'drizzle-orm';
import { recordAudit } from '@/lib/audit';
import { newId } from '@/lib/db/columns';
import type { ServiceContext } from '@/lib/service/context';
import { articles, type ArticleRow } from './schema';

type SeedArticle = Pick<ArticleRow, 'code' | 'name' | 'category' | 'taxCode' | 'postingRule'> & Partial<Pick<ArticleRow, 'splitTaxCode' | 'splitBp' | 'freePrice' | 'invoiceText'>>;

/**
 * Artikel aus SPEC 6.1. Preise sind noch nicht bekannt (TODO(OQ-10)) und bleiben leer;
 * Logis kommt aus der Preisliste. Hund 19 %, Zustellbett 7 % nach D-012 (Steuerberater: OQ-16).
 * „Gutschein-Einlösung“ ist eine Zahlart, kein Artikel (D-066, OQ-24).
 */
export const DEFAULT_ARTICLES: SeedArticle[] = [
  { code: 'LOGIS', name: 'Logis', category: 'lodging', taxCode: 'reduced', postingRule: 'per_night' },
  { code: 'FRUEH', name: 'Frühstück', category: 'breakfast', taxCode: 'reduced', splitTaxCode: 'standard', splitBp: 1500, postingRule: 'per_person_per_night' },
  { code: 'PARK', name: 'Parken', category: 'parking', taxCode: 'standard', postingRule: 'manual' },
  { code: 'HUND', name: 'Hund', category: 'other', taxCode: 'standard', postingRule: 'per_night' },
  { code: 'ZUSTELL', name: 'Zustellbett', category: 'other', taxCode: 'reduced', postingRule: 'per_night' },
  { code: 'MINIBAR', name: 'Minibar', category: 'fnb', taxCode: 'standard', postingRule: 'manual' },
  { code: 'GETRAENK', name: 'Getränk', category: 'fnb', taxCode: 'standard', postingRule: 'manual' },
  { code: 'TAGUNG', name: 'Tagungspauschale', category: 'other', taxCode: 'standard', postingRule: 'manual' },
  { code: 'DIV', name: 'Diverses', category: 'misc', taxCode: 'standard', postingRule: 'manual', freePrice: true },
];

export function seedArticles(ctx: ServiceContext): number {
  let created = 0;
  const nowIso = ctx.now().toISOString();
  DEFAULT_ARTICLES.forEach((a, index) => {
    if (ctx.tx.select({ id: articles.id }).from(articles).where(eq(articles.code, a.code)).get()) return;
    const row: ArticleRow = {
      id: newId(),
      code: a.code,
      name: a.name,
      category: a.category,
      priceCents: null,
      taxCode: a.taxCode,
      splitTaxCode: a.splitTaxCode ?? null,
      splitBp: a.splitBp ?? null,
      invoiceText: a.invoiceText ?? '',
      postingRule: a.postingRule,
      freePrice: a.freePrice ?? false,
      active: true,
      sortOrder: (index + 1) * 10,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: null,
      updatedBy: null,
    };
    ctx.tx.insert(articles).values(row).run();
    recordAudit(ctx, { entityType: 'article', entityId: row.id, action: 'create', after: { code: a.code, name: a.name, taxCode: a.taxCode } });
    created++;
  });
  return created;
}
