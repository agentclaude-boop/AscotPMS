import type { Permission } from '@/lib/permissions/codes';

export const PRICELISTS_PERMISSIONS = {
  write: 'pricelists.write',
} as const satisfies Record<string, Permission>;
