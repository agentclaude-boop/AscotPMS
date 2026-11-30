import type { Permission } from '@/lib/permissions/codes';

export const SETTINGS_PERMISSIONS = {
  /** Firmendaten, Sicherung und übrige Einstellungen */
  write: 'settings.write',
  /** Nummernkreise (ab M2/M5), nur Admin */
  numberRanges: 'settings.number_ranges',
} as const satisfies Record<string, Permission>;
