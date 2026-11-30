import type { EventName } from '@/lib/events';

/** room.changed und room.status_changed kommen mit M2 bzw. M7. */
export const ROOMS_EVENTS = [] as const satisfies readonly EventName[];
