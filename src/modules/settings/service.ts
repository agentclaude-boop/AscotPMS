import path from 'node:path';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/lib/audit';
import { createBackup, type BackupResult, type BackupTarget } from '@/lib/backup';
import type { Db, Tx } from '@/lib/db/client';
import { newId } from '@/lib/db/columns';
import { NotFoundError, PermissionDeniedError, ValidationError } from '@/lib/errors';
import type { MessageKey } from '@/lib/i18n';
import { can, requireAuthenticated, requirePermission } from '@/lib/permissions/require';
import { runService, type Actor, type ServiceContext } from '@/lib/service/context';
import { localDate, localTime } from '@/lib/time';
import { SETTINGS_PERMISSIONS } from './permissions';
import { backupRuns, HOTEL_DATE_ROW_ID, hotelDate, settings, type BackupRunRow } from './schema';

// ---------------------------------------------------------------------------
// Allgemein
// ---------------------------------------------------------------------------

export const SETTING_KEYS = {
  companyProfile: 'company.profile',
  backupConfig: 'backup.config',
} as const;

export function readSetting<T>(tx: Tx, key: string): T | undefined {
  const row = tx.select().from(settings).where(eq(settings.key, key)).get();
  return row ? (row.value as T) : undefined;
}

function writeSetting(ctx: ServiceContext, key: string, value: unknown): void {
  const nowIso = ctx.now().toISOString();
  const actorId = ctx.actor.kind === 'user' ? ctx.actor.userId : null;
  const existing = ctx.tx.select().from(settings).where(eq(settings.key, key)).get();
  if (existing && JSON.stringify(existing.value) === JSON.stringify(value)) return;
  if (existing) {
    ctx.tx.update(settings).set({ value, updatedAt: nowIso, updatedBy: actorId }).where(eq(settings.id, existing.id)).run();
  } else {
    ctx.tx.insert(settings).values({ id: newId(), key, value, createdAt: nowIso, updatedAt: nowIso, createdBy: actorId, updatedBy: actorId }).run();
  }
  recordAudit(ctx, {
    entityType: 'setting',
    entityId: key,
    action: existing ? 'update' : 'create',
    before: existing?.value,
    after: value,
  });
  ctx.events.emit('settings.changed', { key });
}

/** Alle Einstellungen für die Sicherung und den Export bei Neuinstallation (SPEC 6.13). */
export function exportSettings(tx: Tx): Record<string, unknown> {
  return Object.fromEntries(
    tx
      .select()
      .from(settings)
      .orderBy(settings.key)
      .all()
      .map((r) => [r.key, r.value]),
  );
}

function fieldErrorsFrom(error: z.ZodError, messages: Partial<Record<string, MessageKey>> = {}): Record<string, MessageKey> {
  const result: Record<string, MessageKey> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? 'form');
    result[field] ??= messages[field] ?? 'errors.invalidValue';
  }
  return result;
}

// ---------------------------------------------------------------------------
// Firmendaten (Briefkopf, Rechnungsangaben)
// ---------------------------------------------------------------------------

const optionalText = (max: number) => z.string().trim().max(max);

export const companyProfileSchema = z.object({
  hotelName: z.string().trim().min(1).max(120),
  legalName: z.string().trim().min(1).max(120),
  street: z.string().trim().min(1).max(120),
  zip: z.string().trim().min(1).max(12),
  city: z.string().trim().min(1).max(80),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/),
  phone: optionalText(40),
  email: z.union([z.literal(''), z.email().max(120)]),
  website: optionalText(120),
  taxNumber: optionalText(40),
  vatId: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z]{2}[A-Z0-9]{2,13}$/)]),
  bankName: optionalText(80),
  iban: z.union([
    z.literal(''),
    z
      .string()
      .transform((v) => v.replace(/\s+/g, '').toUpperCase())
      .pipe(z.string().regex(/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/)),
  ]),
  bic: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}([A-Z0-9]{3})?$/)]),
  registerCourt: optionalText(80),
  registerNumber: optionalText(40),
  managingDirectors: optionalText(200),
});

export type CompanyProfile = z.infer<typeof companyProfileSchema>;

/**
 * Bekannte Angaben aus CLAUDE.md; alles Übrige fehlt noch. TODO(OQ-3): Steuernummer,
 * USt-IdNr., Bank, Handelsregister, Geschäftsführung, Kontaktdaten, Logo.
 */
export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  hotelName: 'Hotel Ascot Remscheid',
  legalName: 'A&H Hotelmanagement GmbH',
  street: 'Hastener Str. 100',
  zip: '42855',
  city: 'Remscheid',
  country: 'DE',
  phone: '',
  email: '',
  website: '',
  taxNumber: '',
  vatId: '',
  bankName: '',
  iban: '',
  bic: '',
  registerCourt: '',
  registerNumber: '',
  managingDirectors: '',
};

/** Angaben, die für Rechnungen (§ 14 UStG) und den Briefkopf nötig sind. */
export const REQUIRED_FOR_DOCUMENTS: (keyof CompanyProfile)[] = [
  'phone',
  'email',
  'taxNumber',
  'vatId',
  'bankName',
  'iban',
  'bic',
  'registerCourt',
  'registerNumber',
  'managingDirectors',
];

export function getCompanyProfile(ctx: ServiceContext): CompanyProfile {
  requireAuthenticated(ctx);
  return { ...DEFAULT_COMPANY_PROFILE, ...readSetting<CompanyProfile>(ctx.tx, SETTING_KEYS.companyProfile) };
}

export function missingCompanyFields(profile: CompanyProfile): (keyof CompanyProfile)[] {
  return REQUIRED_FOR_DOCUMENTS.filter((key) => profile[key].trim() === '');
}

export function updateCompanyProfile(ctx: ServiceContext, input: Record<string, unknown>): CompanyProfile {
  requirePermission(ctx, SETTINGS_PERMISSIONS.write);
  const parsed = companyProfileSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      fieldErrorsFrom(parsed.error, {
        hotelName: 'errors.required',
        legalName: 'errors.required',
        street: 'errors.required',
        zip: 'errors.required',
        city: 'errors.required',
        country: 'errors.countryCode',
        email: 'errors.email',
        vatId: 'errors.vatId',
        iban: 'errors.iban',
        bic: 'errors.bic',
      }),
    );
  }
  writeSetting(ctx, SETTING_KEYS.companyProfile, parsed.data);
  return parsed.data;
}

// ---------------------------------------------------------------------------
// Hoteldatum
// ---------------------------------------------------------------------------

export function getHotelDate(ctx: ServiceContext): string {
  requireAuthenticated(ctx);
  const row = ctx.tx.select().from(hotelDate).where(eq(hotelDate.id, HOTEL_DATE_ROW_ID)).get();
  if (!row) throw new NotFoundError('hotel_date');
  return row.businessDate;
}

// ---------------------------------------------------------------------------
// Sicherung
// ---------------------------------------------------------------------------

export const backupConfigSchema = z.object({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  retentionDays: z.coerce.number().int().min(1).max(365),
  /** Zweites Ziel (USB-Platte oder Cloud-Ordner); leer = keins. */
  secondaryPath: z
    .string()
    .trim()
    .max(260)
    .refine((v) => v === '' || path.isAbsolute(v) || path.win32.isAbsolute(v)),
});

export type BackupConfig = z.infer<typeof backupConfigSchema>;

export const DEFAULT_BACKUP_CONFIG: BackupConfig = { time: '03:00', retentionDays: 30, secondaryPath: '' };

export function readBackupConfig(tx: Tx): BackupConfig {
  return { ...DEFAULT_BACKUP_CONFIG, ...readSetting<BackupConfig>(tx, SETTING_KEYS.backupConfig) };
}

export function getBackupConfig(ctx: ServiceContext): BackupConfig {
  requirePermission(ctx, SETTINGS_PERMISSIONS.write);
  return readBackupConfig(ctx.tx);
}

export function updateBackupConfig(ctx: ServiceContext, input: Record<string, unknown>): BackupConfig {
  requirePermission(ctx, SETTINGS_PERMISSIONS.write);
  const parsed = backupConfigSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      fieldErrorsFrom(parsed.error, { time: 'errors.time', retentionDays: 'errors.retentionDays', secondaryPath: 'errors.absolutePath' }),
    );
  }
  writeSetting(ctx, SETTING_KEYS.backupConfig, parsed.data);
  return parsed.data;
}

export type BackupKind = BackupRunRow['kind'];

export interface RunBackupOptions {
  actor: Actor;
  kind: BackupKind;
  primaryDir: string;
  archiveDir: string;
  appVersion: string;
  ip?: string | null;
  now?: () => Date;
}

/**
 * Führt eine Sicherung aus und protokolliert sie. Läuft außerhalb einer Transaktion,
 * weil VACUUM INTO in keiner Transaktion laufen darf.
 */
export function runBackup(db: Db, options: RunBackupOptions): BackupRunRow[] {
  if (options.kind === 'manual' && !can(options.actor, SETTINGS_PERMISSIONS.write)) {
    throw new PermissionDeniedError(SETTINGS_PERMISSIONS.write);
  }
  const now = options.now ?? (() => new Date());
  const startedAt = now();
  const { config, settingsExport } = db.transaction((tx) => ({ config: readBackupConfig(tx), settingsExport: exportSettings(tx) }));
  const targets: BackupTarget[] = [{ kind: 'primary', dir: options.primaryDir }];
  if (config.secondaryPath) targets.push({ kind: 'secondary', dir: config.secondaryPath });

  const results = createBackup({
    sqlite: db.$client,
    archiveDir: options.archiveDir,
    targets,
    retentionDays: config.retentionDays,
    now: startedAt,
    settingsExport,
    appVersion: options.appVersion,
  });

  return runService(db, { actor: options.actor, ip: options.ip ?? null, now }, (ctx) => recordBackupResults(ctx, options.kind, startedAt, results));
}

function recordBackupResults(ctx: ServiceContext, kind: BackupKind, startedAt: Date, results: BackupResult[]): BackupRunRow[] {
  const finishedAt = ctx.now().toISOString();
  const actorId = ctx.actor.kind === 'user' ? ctx.actor.userId : null;
  const rows: BackupRunRow[] = results.map((r) => ({
    id: newId(),
    startedAt: startedAt.toISOString(),
    finishedAt,
    kind,
    status: r.status,
    target: r.target,
    filePath: r.filePath,
    sizeBytes: r.sizeBytes,
    sha256: r.sha256,
    error: r.error,
    createdAt: finishedAt,
    updatedAt: finishedAt,
    createdBy: actorId,
    updatedBy: actorId,
  }));
  for (const row of rows) {
    ctx.tx.insert(backupRuns).values(row).run();
    recordAudit(ctx, {
      entityType: 'backup',
      entityId: row.id,
      action: 'run',
      after: { kind: row.kind, target: row.target, status: row.status, filePath: row.filePath, sha256: row.sha256, error: row.error },
    });
    ctx.events.emit('backup.completed', { runId: row.id, status: row.status });
  }
  return rows;
}

export function listBackupRuns(ctx: ServiceContext, limit = 50): BackupRunRow[] {
  requirePermission(ctx, SETTINGS_PERMISSIONS.write);
  return ctx.tx.select().from(backupRuns).orderBy(desc(backupRuns.startedAt), desc(backupRuns.id)).limit(limit).all();
}

/** Letzte erfolgreiche Sicherung im ersten Ziel (für Cockpit und /health). */
export function lastSuccessfulBackup(tx: Tx): BackupRunRow | undefined {
  return tx
    .select()
    .from(backupRuns)
    .where(eq(backupRuns.status, 'ok'))
    .orderBy(desc(backupRuns.startedAt), desc(backupRuns.id))
    .all()
    .find((r) => r.target === 'primary');
}

export function lastBackupRun(tx: Tx): BackupRunRow | undefined {
  return tx.select().from(backupRuns).orderBy(desc(backupRuns.startedAt), desc(backupRuns.id)).limit(1).get();
}

/** Ist eine planmäßige Sicherung fällig? Einmal je Tag zur eingestellten Uhrzeit oder danach. */
export function isScheduledBackupDue(tx: Tx, now: Date, currentLocalTime: string): boolean {
  const config = readBackupConfig(tx);
  const last = lastSuccessfulBackup(tx);
  if (!last) return true;
  const today = localDate(now);
  if (currentLocalTime < config.time) {
    // Vor der Uhrzeit: nur nachholen, wenn die letzte Sicherung älter als 24 Stunden ist.
    return now.getTime() - Date.parse(last.startedAt) > 24 * 3_600_000;
  }
  const lastAt = new Date(last.startedAt);
  return localDate(lastAt) < today || localTime(lastAt) < config.time;
}
