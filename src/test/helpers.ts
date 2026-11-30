import { openMemoryDatabase, type Db } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrate';
import { EventBus } from '@/lib/events';
import { runService, systemActor, type Actor, type ServiceContext } from '@/lib/service/context';
import { seedBase, seedTestUserAccounts } from '@/server/seed';
import { authenticate, login, type LoginResult } from '@/modules/users';
import type { UserActor } from '@/lib/service/context';

/** Festes Hoteldatum der Tests, damit sie nicht vom echten Datum abhängen. */
export const TEST_HOTEL_DATE = '2026-11-30';

/** Frische Datenbank im Speicher mit allen Migrationen und Grunddaten. */
export function createTestDb(options: { testUsers?: boolean; hotelDate?: string } = {}): Db {
  const db = openMemoryDatabase();
  runMigrations(db);
  seedBase(db);
  if (options.testUsers ?? true) seedTestUserAccounts(db);
  setHotelDate(db, options.hotelDate ?? TEST_HOTEL_DATE);
  return db;
}

export function setHotelDate(db: Db, day: string): void {
  db.$client.prepare('UPDATE hotel_date SET business_date = ?').run(day);
}

/** Stellbare Uhr für Tests. */
export class TestClock {
  constructor(private current: Date = new Date('2026-11-30T09:00:00.000Z')) {}
  now = (): Date => new Date(this.current);
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
  set(iso: string): void {
    this.current = new Date(iso);
  }
}

export function run<T>(db: Db, actor: Actor, fn: (ctx: ServiceContext) => T, options: { now?: () => Date; bus?: EventBus; ip?: string } = {}): T {
  return runService(db, { actor, now: options.now, bus: options.bus, ip: options.ip ?? '127.0.0.1' }, fn);
}

export function asSystem<T>(db: Db, fn: (ctx: ServiceContext) => T): T {
  return run(db, systemActor('test'), fn);
}

export function loginAs(db: Db, loginName: string, password: string, now?: () => Date): LoginResult {
  return run(db, systemActor('login'), (ctx) => login(ctx, { login: loginName, password }), { now });
}

/** Meldet einen Testbenutzer an und liefert den Akteur mit seinen Rechten. */
export function actorFor(db: Db, loginName: string, password = 'ascot-test'): UserActor {
  const result = loginAs(db, loginName, password);
  if (!result.ok) throw new Error(`Anmeldung ${loginName} fehlgeschlagen: ${result.reason}`);
  const actor = db.transaction((tx) => authenticate(tx, result.token, new Date()));
  if (!actor) throw new Error('Sitzung ungültig');
  return actor;
}
