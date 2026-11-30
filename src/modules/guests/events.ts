import type { EventName } from '@/lib/events';

export const GUESTS_EVENTS = ['guest.changed'] as const satisfies readonly EventName[];
