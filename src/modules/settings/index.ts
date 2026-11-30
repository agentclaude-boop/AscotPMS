/** Öffentliche Schnittstelle des Moduls settings (Firmendaten, Hoteldatum, Sicherung). */
export {
  getCompanyProfile,
  updateCompanyProfile,
  missingCompanyFields,
  getHotelDate,
  getBackupConfig,
  updateBackupConfig,
  readBackupConfig,
  runBackup,
  listBackupRuns,
  lastSuccessfulBackup,
  lastBackupRun,
  isScheduledBackupDue,
  exportSettings,
  DEFAULT_COMPANY_PROFILE,
  DEFAULT_BACKUP_CONFIG,
  REQUIRED_FOR_DOCUMENTS,
  SETTING_KEYS,
  type CompanyProfile,
  type BackupConfig,
  type BackupKind,
  type RunBackupOptions,
} from './service';
export { seedSettings, seedHotelDate } from './seed';
export { SETTINGS_PERMISSIONS } from './permissions';
export { SETTINGS_EVENTS } from './events';
export type { BackupRunRow } from './schema';
