import { describe, expect, it } from 'vitest';
import { PermissionDeniedError, ValidationError } from '@/lib/errors';
import { actorFor, createTestDb, run } from '@/test/helpers';
import { createCompany, createGuest, findSimilarGuests, listCompanies, normalizeSearch, searchGuests, updateCompany, updateGuest } from './index';

const anna = { salutation: 'Frau', firstName: 'Anna', lastName: 'Müller', city: 'Köln', country: 'de', nationality: 'DE', email: 'anna@example.org', phone: '0221 123456' };

describe('Gäste', () => {
  it('Suchtext ohne Umlaute und Groß-/Kleinschreibung', () => {
    expect(normalizeSearch('  Müller-Lüdenscheidt  Straße ')).toBe('mueller-luedenscheidt strasse');
    expect(normalizeSearch('José')).toBe('jose');
  });

  it('anlegen, finden über Name mit und ohne Umlaut, E-Mail, Ort und Telefon', () => {
    const db = createTestDb();
    const rez = actorFor(db, 'rezeption');
    const g = run(db, rez, (ctx) => createGuest(ctx, anna));
    expect(g.country).toBe('DE');
    for (const q of ['müller', 'Mueller', 'anna mül', 'anna@example', 'köln', '123456']) {
      expect(run(db, rez, (ctx) => searchGuests(ctx, q)).map((h) => h.name), q).toEqual(['Müller, Anna']);
    }
    expect(run(db, rez, (ctx) => searchGuests(ctx, 'm'))).toEqual([]);
  });

  it('Wohnsitzland und Staatsangehörigkeit sind Pflicht', () => {
    const db = createTestDb();
    try {
      run(db, actorFor(db, 'rezeption'), (ctx) => createGuest(ctx, { ...anna, country: '', nationality: 'Deutsch', email: 'kaputt' }));
      throw new Error('erwartet');
    } catch (error) {
      expect((error as ValidationError).fieldErrors).toEqual({ country: 'errors.countryCode', nationality: 'errors.countryCode', email: 'errors.email' });
    }
  });

  it('mögliche Dubletten über Name, E-Mail oder Telefon', () => {
    const db = createTestDb();
    run(db, actorFor(db, 'rezeption'), (ctx) => createGuest(ctx, anna));
    expect(db.transaction((tx) => findSimilarGuests(tx, { firstName: 'anna', lastName: 'MUELLER' }))).toHaveLength(1);
    expect(db.transaction((tx) => findSimilarGuests(tx, { lastName: 'Schmidt', email: 'ANNA@example.org' }))).toHaveLength(1);
    expect(db.transaction((tx) => findSimilarGuests(tx, { lastName: 'Schmidt', phone: '+49 221 123456' }))).toHaveLength(0);
    expect(db.transaction((tx) => findSimilarGuests(tx, { lastName: 'Schmidt', phone: '0221/123456' }))).toHaveLength(1);
  });

  it('ändern mit Audit; nur mit reservations.write', () => {
    const db = createTestDb();
    const g = run(db, actorFor(db, 'rezeption'), (ctx) => createGuest(ctx, anna));
    expect(() => run(db, actorFor(db, 'hk'), (ctx) => updateGuest(ctx, g.id, { ...anna, city: 'Bonn' }))).toThrow(PermissionDeniedError);
    expect(() => run(db, actorFor(db, 'buchhaltung'), (ctx) => searchGuests(ctx, 'anna'))).toThrow(PermissionDeniedError);
    expect(run(db, actorFor(db, 'rezeption'), (ctx) => updateGuest(ctx, g.id, { ...anna, city: 'Bonn' })).city).toBe('Bonn');
  });
});

describe('Firmen', () => {
  it('anlegen mit Standard-Zahlungsbedingung, suchen, ändern', () => {
    const db = createTestDb();
    const rez = actorFor(db, 'rezeption');
    const c = run(db, rez, (ctx) => createCompany(ctx, { name: 'Muster GmbH', city: 'Remscheid', vatId: 'de123456789' }));
    expect(c).toMatchObject({ vatId: 'DE123456789', paymentTerms: 'Zahlbar sofort nach Erhalt der Rechnung.' });
    expect(run(db, rez, (ctx) => listCompanies(ctx, 'muster')).map((x) => x.name)).toEqual(['Muster GmbH']);
    const g = run(db, rez, (ctx) => createGuest(ctx, { ...anna, companyId: c.id }));
    expect(g.companyId).toBe(c.id);
    expect(run(db, rez, (ctx) => searchGuests(ctx, 'anna'))[0]?.companyName).toBe('Muster GmbH');
    expect(run(db, rez, (ctx) => updateCompany(ctx, c.id, { name: 'Muster AG' })).name).toBe('Muster AG');
  });
});
