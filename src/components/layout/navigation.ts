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
      { href: '/settings/rooms', label: 'nav.rooms' },
    ],
  },
  {
    label: 'nav.groups.administration',
    items: [
      { href: '/settings/company', label: 'nav.company', permission: 'settings.write' },
      { href: '/settings/users', label: 'nav.users', permission: 'users.admin' },
      { href: '/settings/roles', label: 'nav.roles', permission: 'users.admin' },
      { href: '/settings/backup', label: 'nav.backup', permission: 'settings.write' },
      { href: '/audit', label: 'nav.audit', permission: 'audit.read' },
      { href: '/health', label: 'nav.health' },
    ],
  },
];
