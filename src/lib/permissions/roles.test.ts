import { describe, expect, it } from 'vitest';
import { PERMISSIONS, type Permission } from './codes';
import { DEFAULT_ROLES, type RoleKey } from './roles';

/**
 * Rechte-Matrix aus SPEC Abschnitt 4 (Zellen ohne reines Ja/Nein nach D-031).
 * Reihenfolge der Spalten: Admin, Manager, Rezeption, HK-Leitung, Buchhaltung.
 */
const MATRIX: Record<Permission, [boolean, boolean, boolean, boolean, boolean]> = {
  'reservations.write': [true, true, true, false, false],
  'offers.write': [true, true, true, false, false],
  'frontoffice.checkin': [true, true, true, false, false],
  'billing.invoice.create': [true, true, true, false, false],
  'billing.invoice.cancel': [true, true, false, false, false],
  'billing.discount': [true, true, true, false, false],
  'billing.discount.unlimited': [true, true, false, false, false],
  'cash.manage': [true, true, true, false, false],
  'cash.read': [true, true, true, false, true],
  'pricelists.write': [true, true, false, false, false],
  'rooms.write': [true, true, false, false, false],
  'cards.view': [true, true, false, false, false],
  'cards.delete': [true, true, false, false, false],
  'guests.delete': [true, true, false, false, false],
  'housekeeping.lists': [true, true, true, true, false],
  'payroll.run': [true, true, false, true, false],
  'payroll.read': [true, true, false, true, true],
  'imports.run': [true, true, true, false, false],
  'day.close': [true, true, true, false, false],
  'reports.daily': [true, true, true, false, false],
  'reports.housekeeping': [true, true, false, true, false],
  'reports.finance': [true, true, false, false, true],
  'exports.day_close': [true, true, true, false, true],
  'exports.run': [true, true, false, false, true],
  'audit.read': [true, true, false, false, true],
  'users.admin': [true, false, false, false, false],
  'migration.run': [true, false, false, false, false],
  'backup.restore': [true, false, false, false, false],
  'settings.write': [true, true, false, false, false],
  'settings.number_ranges': [true, false, false, false, false],
};

const COLUMNS: RoleKey[] = ['admin', 'manager', 'reception', 'housekeeping_lead', 'accounting'];

describe('Standardrollen', () => {
  it('decken jeden Rechte-Code in der Matrix ab', () => {
    expect(Object.keys(MATRIX).sort()).toEqual([...PERMISSIONS].sort());
  });

  it('gibt es genau fünf, mit eindeutigen Schlüsseln', () => {
    expect(DEFAULT_ROLES.map((r) => r.key)).toEqual(COLUMNS);
  });

  for (const permission of PERMISSIONS) {
    it(`entsprechen für ${permission} der SPEC`, () => {
      const actual = COLUMNS.map((key) => DEFAULT_ROLES.find((r) => r.key === key)!.permissions.includes(permission));
      expect(actual).toEqual(MATRIX[permission]);
    });
  }
});
