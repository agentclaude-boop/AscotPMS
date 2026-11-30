import type { Permission } from '@/lib/permissions/codes';

export const RESERVATIONS_PERMISSIONS = {
  /** anlegen, ändern, verschieben, stornieren, No-Show */
  write: 'reservations.write',
} as const satisfies Record<string, Permission>;
