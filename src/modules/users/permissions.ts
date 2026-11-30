import type { Permission } from '@/lib/permissions/codes';

/** Rechte, die dieses Modul prüft. */
export const USERS_PERMISSIONS = {
  /** Benutzer, Rollen, Rechte verwalten */
  manage: 'users.admin',
  /** Änderungsprotokoll lesen */
  auditRead: 'audit.read',
} as const satisfies Record<string, Permission>;
