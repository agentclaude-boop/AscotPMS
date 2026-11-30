import type { EventName } from '@/lib/events';

export const PRICELISTS_EVENTS = ['pricelist.changed'] as const satisfies readonly EventName[];
