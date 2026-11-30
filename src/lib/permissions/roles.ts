import { PERMISSIONS, type Permission } from './codes';

export type RoleKey = 'admin' | 'manager' | 'reception' | 'housekeeping_lead' | 'accounting';

export interface DefaultRole {
  key: RoleKey;
  name: string;
  permissions: Permission[];
}

/**
 * Standardrollen laut SPEC Abschnitt 4. Werden per Seed in die Datenbank geschrieben;
 * danach gilt die Datenbank (Admin kann die Rechte je Rolle ändern).
 */
export const DEFAULT_ROLES: DefaultRole[] = [
  {
    key: 'admin',
    name: 'Admin',
    permissions: [...PERMISSIONS],
  },
  {
    key: 'manager',
    name: 'Manager',
    permissions: PERMISSIONS.filter(
      (p) =>
        // nur Admin: Benutzer/Rollen/TSE, Migration, Wiederherstellung, Nummernkreise
        !['users.admin', 'migration.run', 'backup.restore', 'settings.number_ranges'].includes(p),
    ),
  },
  {
    key: 'reception',
    name: 'Rezeption',
    permissions: [
      'reservations.write',
      'offers.write',
      'frontoffice.checkin',
      'billing.invoice.create',
      'billing.discount',
      'cash.manage',
      'cash.read',
      'housekeeping.lists',
      'imports.run',
      'day.close',
      'reports.daily',
      'exports.day_close',
    ],
  },
  {
    key: 'housekeeping_lead',
    name: 'Housekeeping-Leitung',
    permissions: ['housekeeping.lists', 'payroll.run', 'payroll.read', 'reports.housekeeping'],
  },
  {
    key: 'accounting',
    name: 'Buchhaltung',
    permissions: ['cash.read', 'payroll.read', 'reports.finance', 'exports.day_close', 'exports.run', 'audit.read'],
  },
];
