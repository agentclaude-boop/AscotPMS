import type { EventName } from '@/lib/events';

/** room.status_changed kommt mit M7. */
export const ROOMS_EVENTS = ['room.changed'] as const satisfies readonly EventName[];
