/**
 * Rechte-Codes (SPEC 4, Zellen ohne reines Ja/Nein nach D-031).
 * Rollen bündeln Codes; geprüft wird immer serverseitig mit requirePermission.
 */
export const PERMISSIONS = [
  'reservations.write',
  'offers.write',
  'frontoffice.checkin',
  'billing.invoice.create',
  'billing.invoice.cancel',
  'billing.discount',
  'billing.discount.unlimited',
  'cash.manage',
  'cash.read',
  'pricelists.write',
  'rooms.write',
  'cards.view',
  'cards.delete',
  'guests.delete',
  'housekeeping.lists',
  'payroll.run',
  'payroll.read',
  'imports.run',
  'day.close',
  'reports.daily',
  'reports.housekeeping',
  'reports.finance',
  'exports.day_close',
  'exports.run',
  'audit.read',
  'users.admin',
  'migration.run',
  'backup.restore',
  'settings.write',
  'settings.number_ranges',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

/** Gruppen für die Rechte-Matrix in der Oberfläche. */
export const PERMISSION_GROUPS: { key: string; permissions: Permission[] }[] = [
  { key: 'reservations', permissions: ['reservations.write', 'offers.write', 'frontoffice.checkin', 'imports.run', 'day.close'] },
  {
    key: 'billing',
    permissions: [
      'billing.invoice.create',
      'billing.invoice.cancel',
      'billing.discount',
      'billing.discount.unlimited',
      'cash.manage',
      'cash.read',
    ],
  },
  { key: 'masterData', permissions: ['pricelists.write', 'rooms.write'] },
  { key: 'guests', permissions: ['cards.view', 'cards.delete', 'guests.delete'] },
  { key: 'housekeeping', permissions: ['housekeeping.lists', 'payroll.run', 'payroll.read'] },
  {
    key: 'reports',
    permissions: ['reports.daily', 'reports.housekeeping', 'reports.finance', 'exports.day_close', 'exports.run'],
  },
  {
    key: 'administration',
    permissions: ['audit.read', 'users.admin', 'settings.write', 'settings.number_ranges', 'migration.run', 'backup.restore'],
  },
];
