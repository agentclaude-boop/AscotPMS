import { eq } from 'drizzle-orm';
import { recordAudit } from '@/lib/audit';
import { newId } from '@/lib/db/columns';
import type { ServiceContext } from '@/lib/service/context';
import { localDate } from '@/lib/time';
import { HOTEL_DATE_ROW_ID, hotelDate, settings } from './schema';
import { DEFAULT_BACKUP_CONFIG, DEFAULT_COMPANY_PROFILE, SETTING_KEYS } from './service';
export { seedTaxRates } from './tax';
export { seedNumberRanges } from './numbering';

/** Legt fehlende Einstellungen mit Standardwerten an; vorhandene bleiben unverändert. */
export function seedSettings(ctx: ServiceContext): number {
  const defaults: Record<string, unknown> = {
    // TODO(OQ-3): Firmendaten vervollständigen, sobald sie vorliegen.
    [SETTING_KEYS.companyProfile]: DEFAULT_COMPANY_PROFILE,
    [SETTING_KEYS.backupConfig]: DEFAULT_BACKUP_CONFIG,
  };
  let created = 0;
  const nowIso = ctx.now().toISOString();
  for (const [key, value] of Object.entries(defaults)) {
    if (ctx.tx.select({ id: settings.id }).from(settings).where(eq(settings.key, key)).get()) continue;
    const id = newId();
    ctx.tx.insert(settings).values({ id, key, value, createdAt: nowIso, updatedAt: nowIso }).run();
    recordAudit(ctx, { entityType: 'setting', entityId: key, action: 'create', after: value });
    created++;
  }
  return created;
}

/** Startwert des Hoteldatums: heutiger Kalendertag in Remscheid. */
export function seedHotelDate(ctx: ServiceContext): boolean {
  if (ctx.tx.select({ id: hotelDate.id }).from(hotelDate).where(eq(hotelDate.id, HOTEL_DATE_ROW_ID)).get()) return false;
  const nowIso = ctx.now().toISOString();
  const value = { businessDate: localDate(ctx.now()) };
  ctx.tx.insert(hotelDate).values({ id: HOTEL_DATE_ROW_ID, ...value, createdAt: nowIso, updatedAt: nowIso }).run();
  recordAudit(ctx, { entityType: 'hotel_date', entityId: HOTEL_DATE_ROW_ID, action: 'create', after: value });
  return true;
}
