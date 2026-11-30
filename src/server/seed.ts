import type { Db } from '@/lib/db/client';
import { runService, systemActor } from '@/lib/service/context';
import { seedArticles } from '@/modules/articles';
import { seedCategories, seedRooms } from '@/modules/rooms';
import { seedHotelDate, seedNumberRanges, seedSettings, seedTaxRates } from '@/modules/settings';
import { createInitialAdmin, seedRoles, seedTestUsers } from '@/modules/users';

export interface SeedSummary {
  roles: number;
  rooms: number;
  categories: number;
  settings: number;
  hotelDate: boolean;
  taxRates: number;
  numberRanges: number;
  articles: number;
}

/** Grunddaten, die jede Installation braucht. Mehrfach ausführbar ohne Dubletten. */
export function seedBase(db: Db, now?: () => Date): SeedSummary {
  return runService(db, { actor: systemActor('seed'), now }, (ctx) => ({
    roles: seedRoles(ctx),
    rooms: seedRooms(ctx),
    categories: seedCategories(ctx),
    settings: seedSettings(ctx),
    hotelDate: seedHotelDate(ctx),
    taxRates: seedTaxRates(ctx),
    numberRanges: seedNumberRanges(ctx),
    articles: seedArticles(ctx),
  }));
}

/** Testbenutzer je Rolle, nur für Entwicklung und Abnahme (D-037). */
export function seedTestUserAccounts(db: Db): number {
  return runService(db, { actor: systemActor('seed') }, (ctx) => seedTestUsers(ctx));
}

export function seedInitialAdmin(db: Db): { login: string; password: string } | null {
  return runService(db, { actor: systemActor('install') }, (ctx) => createInitialAdmin(ctx));
}
