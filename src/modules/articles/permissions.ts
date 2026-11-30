import type { Permission } from '@/lib/permissions/codes';

/** Artikel pflegt, wer Preislisten pflegt (SPEC 4: pricelists.write = „Preislisten, Artikel“). */
export const ARTICLES_PERMISSIONS = {
  write: 'pricelists.write',
} as const satisfies Record<string, Permission>;
