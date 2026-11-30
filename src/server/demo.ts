import type { Db } from '@/lib/db/client';
import { runService, systemActor, type ServiceContext } from '@/lib/service/context';
import { listArticles, updateArticle } from '@/modules/articles';
import { createCompany, createGuest } from '@/modules/guests';
import { addPeriod, createPricelist, listPricelists } from '@/modules/pricelists';
import { listCategories } from '@/modules/rooms';

/**
 * Demo-Daten für Entwicklung, E2E-Tests und Abnahme (D-065). Die Preise sind erfunden und
 * deutlich als Beispiel benannt; die Installation legt sie nie an. TODO(OQ-10): echte Preise.
 */
export const DEMO_PRICES: Record<string, [weekday: number, weekend: number]> = {
  EZ: [8900, 7900],
  DZ: [10900, 9900],
  DZE: [9900, 8900],
  SUITE: [16900, 15900],
};

const MO_DO = 1 | 2 | 4 | 8;
const FR_SO = 16 | 32 | 64;

function demoArticles(ctx: ServiceContext) {
  const demoPrices: Record<string, string> = { FRUEH: '15,00', PARK: '8,00', HUND: '12,00', ZUSTELL: '25,00', MINIBAR: '3,50', GETRAENK: '3,90', TAGUNG: '49,00' };
  for (const a of listArticles(ctx)) {
    const price = demoPrices[a.code];
    if (!price || a.priceCents !== null) continue;
    updateArticle(ctx, a.id, {
      code: a.code,
      name: a.name,
      category: a.category,
      price,
      taxCode: a.taxCode,
      splitTaxCode: a.splitTaxCode ?? '',
      splitPercent: a.splitBp ? String(a.splitBp / 100) : '',
      invoiceText: a.invoiceText,
      postingRule: a.postingRule,
      freePrice: a.freePrice,
      active: a.active,
      sortOrder: a.sortOrder,
    });
  }
}

export function seedDemo(db: Db): boolean {
  return runService(db, { actor: systemActor('demo') }, (ctx) => {
    if (listPricelists(ctx).some((p) => p.name.includes('Beispiel'))) return false;
    const categories = listCategories(ctx);
    const year = Number(new Date().toISOString().slice(0, 4));
    const standard = createPricelist(ctx, {
      name: 'Standard (Beispielpreise)',
      kind: 'standard',
      validFrom: `${year - 1}-01-01`,
      validTo: `${year + 2}-12-31`,
      priority: 10,
      freeCancelDays: 2,
      lateCancelRule: 'first_night',
      noshowRule: 'percent',
      noshowPercent: '80',
      cancellationTerms: 'Beispiel: Kostenfreie Stornierung bis 2 Tage vor Anreise. Danach wird die erste Nacht berechnet. Bei Nichtanreise 80 % des Logis.',
    });
    for (const c of categories) {
      const prices = DEMO_PRICES[c.code];
      if (!prices) continue;
      addPeriod(ctx, standard.id, { categoryId: c.id, from: standard.validFrom, to: standard.validTo!, weekdays: MO_DO, price: prices[0], minStay: '' });
      addPeriod(ctx, standard.id, { categoryId: c.id, from: standard.validFrom, to: standard.validTo!, weekdays: FR_SO, price: prices[1], minStay: '' });
    }
    const muster = createCompany(ctx, { name: 'Muster GmbH (Beispiel)', street: 'Musterweg 1', zip: '42853', city: 'Remscheid', vatId: 'DE999999999', customerNumber: 'K-1001', billingEmail: 'rechnung@example.org' });
    const firm = createPricelist(ctx, { name: 'Muster GmbH (Beispiel-Firmenpreis)', kind: 'company', companyId: muster.id, validFrom: standard.validFrom, validTo: standard.validTo, priority: 30, freeCancelDays: 1, lateCancelRule: 'first_night' });
    for (const c of categories.filter((x) => x.code === 'EZ' || x.code === 'DZE')) {
      addPeriod(ctx, firm.id, { categoryId: c.id, from: firm.validFrom, to: firm.validTo!, weekdays: 127, price: 7900, minStay: '' });
    }
    for (const g of [
      { salutation: 'Frau', firstName: 'Anna', lastName: 'Becker', city: 'Köln', country: 'DE', nationality: 'DE', email: 'anna.becker@example.org' },
      { salutation: 'Herr', firstName: 'Jan', lastName: 'de Vries', city: 'Utrecht', country: 'NL', nationality: 'NL', language: 'en' },
      { salutation: 'Herr', firstName: 'Thomas', lastName: 'Schmitz', city: 'Remscheid', country: 'DE', nationality: 'DE', companyId: muster.id, phone: '02191 555123' },
    ]) {
      createGuest(ctx, g);
    }
    demoArticles(ctx);
    return true;
  });
}
