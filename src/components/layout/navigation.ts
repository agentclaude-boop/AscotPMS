import type { MessageKey } from '@/lib/i18n';
import type { Permission } from '@/lib/permissions/codes';

export interface NavItem {
  href: string;
  label: MessageKey;
  /** Ohne Angabe: jeder angemeldete Benutzer. Die Prüfung selbst liegt immer im Service. */
  permission?: Permission;
}

export const NAV_GROUPS: { label: MessageKey; items: NavItem[] }[] = [
  {
    label: 'nav.groups.work',
    items: [
      { href: '/', label: 'nav.cockpit' },
      { href: '/plan', label: 'nav.plan' },
      { href: '/reservations', label: 'nav.reservations' },
      { href: '/availability', label: 'nav.availability' },
      { href: '/reservations/journal', label: 'nav.journal' },
    ],
  },
  {
    label: 'nav.groups.masterData',
    items: [
      { href: '/settings/rooms', label: 'nav.rooms' },
      { href: '/pricelists', label: 'nav.pricelists' },
      { href: '/settings/articles', label: 'nav.articles' },
      { href: '/companies', label: 'nav.companies' },
    ],
  },
  {
    label: 'nav.groups.administration',
    items: [
      { href: '/settings/company', label: 'nav.company', permission: 'settings.write' },
      { href: '/settings/tax-rates', label: 'nav.taxRates', permission: 'settings.write' },
      { href: '/settings/number-ranges', label: 'nav.numberRanges', permission: 'settings.number_ranges' },
      { href: '/settings/users', label: 'nav.users', permission: 'users.admin' },
      { href: '/settings/roles', label: 'nav.roles', permission: 'users.admin' },
      { href: '/settings/backup', label: 'nav.backup', permission: 'settings.write' },
      { href: '/audit', label: 'nav.audit', permission: 'audit.read' },
      { href: '/health', label: 'nav.health' },
    ],
  },
];
