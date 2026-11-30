import type { Permission } from '@/lib/permissions/codes';

/**
 * Gäste und Firmen anlegen und ändern gehört zur Reservierung (SPEC 4 kennt kein eigenes Recht).
 * Löschen/Anonymisieren (guests.delete) und Kartendaten kommen mit M3.
 */
export const GUESTS_PERMISSIONS = {
  write: 'reservations.write',
  delete: 'guests.delete',
} as const satisfies Record<string, Permission>;
