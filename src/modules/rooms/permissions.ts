import type { Permission } from '@/lib/permissions/codes';

/** Zimmer-Stammdaten ändern und sperren kommt mit M2; M1 liest nur. */
export const ROOMS_PERMISSIONS = {
  write: 'rooms.write',
} as const satisfies Record<string, Permission>;
