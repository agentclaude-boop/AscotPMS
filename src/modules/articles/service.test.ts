import { describe, expect, it } from 'vitest';
import { PermissionDeniedError, ValidationError } from '@/lib/errors';
import { actorFor, asSystem, createTestDb, run } from '@/test/helpers';
import { articlesWithoutPrice, createArticle, listArticles, updateArticle } from './index';

const base = { code: 'SAUNA', name: 'Sauna', category: 'other', price: '8,50', taxCode: 'standard', splitTaxCode: '', splitPercent: '', invoiceText: 'Saunanutzung', postingRule: 'manual', sortOrder: 100 };

describe('Artikel', () => {
  it('Seed nach SPEC: Frühstück 7 % mit 15 % zu 19 %, Hund 19 %, Zustellbett 7 %, Diverses frei, Preise offen', () => {
    const db = createTestDb();
    const list = asSystem(db, (ctx) => listArticles(ctx));
    const by = (code: string) => list.find((a) => a.code === code)!;
    expect(by('FRUEH')).toMatchObject({ taxCode: 'reduced', splitTaxCode: 'standard', splitBp: 1500, postingRule: 'per_person_per_night', priceCents: null });
    expect(by('HUND').taxCode).toBe('standard');
    expect(by('ZUSTELL').taxCode).toBe('reduced');
    expect(by('DIV').freePrice).toBe(true);
    expect(list.find((a) => a.name.includes('Gutschein'))).toBeUndefined();
    expect(db.transaction((tx) => articlesWithoutPrice(tx)).map((a) => a.code)).toContain('FRUEH');
  });

  it('anlegen mit Preis in Cent und Rechnungstext', () => {
    const db = createTestDb();
    const a = run(db, actorFor(db, 'manager'), (ctx) => createArticle(ctx, base));
    expect(a).toMatchObject({ code: 'SAUNA', priceCents: 850, invoiceText: 'Saunanutzung', splitBp: null });
  });

  it('prüft Preis, Steueraufteilung und Code', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    try {
      run(db, admin, (ctx) => createArticle(ctx, { ...base, code: 'LOGIS', price: '-1', splitTaxCode: 'standard', splitPercent: '150' }));
      throw new Error('erwartet');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).fieldErrors).toMatchObject({ price: 'errors.amount', splitPercent: 'errors.splitPercent', splitTaxCode: 'errors.splitSameTax' });
    }
    expect(() => run(db, admin, (ctx) => createArticle(ctx, { ...base, code: 'LOGIS' }))).toThrow(ValidationError);
  });

  it('ändern und deaktivieren nur mit pricelists.write', () => {
    const db = createTestDb();
    const a = run(db, actorFor(db, 'admin'), (ctx) => createArticle(ctx, base));
    expect(() => run(db, actorFor(db, 'rezeption'), (ctx) => updateArticle(ctx, a.id, { ...base, active: 'false' }))).toThrow(PermissionDeniedError);
    const off = run(db, actorFor(db, 'manager'), (ctx) => updateArticle(ctx, a.id, { ...base, active: 'false' }));
    expect(off.active).toBe(false);
  });
});
