import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { auditLog } from '@/lib/audit/schema';
import { PermissionDeniedError, ValidationError } from '@/lib/errors';
import { actorFor, asSystem, createTestDb, run, TestClock } from '@/test/helpers';
import { seedBase } from '@/server/seed';
import {
  DEFAULT_COMPANY_PROFILE,
  getCompanyProfile,
  getHotelDate,
  isScheduledBackupDue,
  missingCompanyFields,
  updateBackupConfig,
  updateCompanyProfile,
} from './index';
import { backupRuns, hotelDate } from './schema';

describe('Firmendaten', () => {
  it('Seed enthält die bekannten Angaben; der Rest fehlt sichtbar (OQ-3)', () => {
    const db = createTestDb();
    const profile = asSystem(db, (ctx) => getCompanyProfile(ctx));
    expect(profile).toMatchObject({ legalName: 'A&H Hotelmanagement GmbH', street: 'Hastener Str. 100', zip: '42855', city: 'Remscheid' });
    expect(missingCompanyFields(profile)).toContain('vatId');
  });

  it('Ändern schreibt Vorher/Nachher ins Audit', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => updateCompanyProfile(ctx, { ...DEFAULT_COMPANY_PROFILE, phone: '02191 0000', iban: 'de89 3704 0044 0532 0130 00' }));
    const entry = db.select().from(auditLog).where(eq(auditLog.entityId, 'company.profile')).all().find((e) => e.action === 'update')!;
    expect(entry.userId).toBe(admin.userId);
    expect(entry.before).toMatchObject({ phone: '' });
    expect(entry.after).toMatchObject({ phone: '02191 0000', iban: 'DE89370400440532013000' });
  });

  it('prüft E-Mail, USt-IdNr., IBAN, BIC und Pflichtfelder', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    try {
      run(db, admin, (ctx) => updateCompanyProfile(ctx, { ...DEFAULT_COMPANY_PROFILE, city: '', email: 'kein-mail', vatId: '123', iban: 'XX', bic: 'B' }));
      throw new Error('erwartet ValidationError');
    } catch (error) {
      expect((error as ValidationError).fieldErrors).toEqual({
        city: 'errors.required',
        email: 'errors.email',
        vatId: 'errors.vatId',
        iban: 'errors.iban',
        bic: 'errors.bic',
      });
    }
  });

  it('nur mit settings.write (Admin, Manager)', () => {
    const db = createTestDb();
    for (const login of ['admin', 'manager']) {
      expect(() => run(db, actorFor(db, login), (ctx) => updateCompanyProfile(ctx, DEFAULT_COMPANY_PROFILE))).not.toThrow();
    }
    for (const login of ['rezeption', 'hk', 'buchhaltung']) {
      expect(() => run(db, actorFor(db, login), (ctx) => updateCompanyProfile(ctx, DEFAULT_COMPANY_PROFILE))).toThrow(PermissionDeniedError);
    }
  });

  it('unveränderte Daten erzeugen keinen Audit-Eintrag', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    run(db, admin, (ctx) => updateCompanyProfile(ctx, DEFAULT_COMPANY_PROFILE));
    expect(db.select().from(auditLog).all().filter((e) => e.entityId === 'company.profile' && e.action === 'update')).toHaveLength(0);
  });
});

describe('Sicherungs-Einstellungen', () => {
  it('prüft Uhrzeit, Aufbewahrung und absoluten Pfad', () => {
    const db = createTestDb();
    const admin = actorFor(db, 'admin');
    expect(() => run(db, admin, (ctx) => updateBackupConfig(ctx, { time: '25:00', retentionDays: 0, secondaryPath: 'relativ' }))).toThrow(ValidationError);
    expect(run(db, admin, (ctx) => updateBackupConfig(ctx, { time: '02:30', retentionDays: '14', secondaryPath: 'E:\\Sicherung' }))).toEqual({
      time: '02:30',
      retentionDays: 14,
      secondaryPath: 'E:\\Sicherung',
    });
  });

  it('planmäßige Sicherung ist einmal je Tag ab der Uhrzeit fällig', () => {
    const db = createTestDb();
    const at = (iso: string) => new Date(iso);
    const due = (iso: string, local: string) => db.transaction((tx) => isScheduledBackupDue(tx, at(iso), local));
    // Noch nie gesichert → sofort fällig.
    expect(due('2026-11-30T01:00:00Z', '02:00')).toBe(true);
    const insertRun = (startedAt: string, status: 'ok' | 'failed' = 'ok') =>
      db.insert(backupRuns).values({ id: startedAt, startedAt, kind: 'schedule', status, target: 'primary', createdAt: startedAt, updatedAt: startedAt }).run();
    insertRun('2026-11-30T02:00:00Z'); // 03:00 Ortszeit
    expect(due('2026-11-30T10:00:00Z', '11:00')).toBe(false);
    expect(due('2026-12-01T01:30:00Z', '02:30')).toBe(false); // vor 03:00, letzte < 24 h
    expect(due('2026-12-01T02:00:00Z', '03:00')).toBe(true);
    insertRun('2026-12-01T02:00:00Z', 'failed');
    expect(due('2026-12-01T02:01:00Z', '03:01')).toBe(true); // Fehlschlag zählt nicht
    // PC war zwei Tage aus: vor der Uhrzeit nachholen, weil älter als 24 h.
    expect(due('2026-12-03T00:30:00Z', '01:30')).toBe(true);
  });
});

describe('Hoteldatum', () => {
  it('hat genau eine Zeile; eine zweite wird von der Datenbank abgelehnt', () => {
    const db = createTestDb({ testUsers: false });
    expect(db.select().from(hotelDate).all()).toHaveLength(1);
    let message = '';
    try {
      db.insert(hotelDate).values({ id: 'zweite', businessDate: '2026-12-01', createdAt: 'x', updatedAt: 'x' }).run();
    } catch (error) {
      message = String((error as { cause?: Error }).cause?.message ?? error);
    }
    expect(message).toMatch(/CHECK constraint/);
  });

  it('Startwert ist der Kalendertag in Remscheid', () => {
    const db = createTestDb({ testUsers: false });
    expect(asSystem(db, (ctx) => getHotelDate(ctx))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('Seed ist mehrfach ausführbar', () => {
    const db = createTestDb({ testUsers: false });
    const clock = new TestClock();
    expect(seedBase(db, clock.now)).toEqual({ roles: 0, rooms: 0, categories: 0, settings: 0, hotelDate: false, taxRates: 0, numberRanges: 0, articles: 0 });
  });
});
