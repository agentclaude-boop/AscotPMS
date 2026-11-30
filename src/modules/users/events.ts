import type { EventName } from '@/lib/events';

/** Ereignisse, die dieses Modul auslöst (Nutzlast siehe EventMap in src/lib/events). */
export const USERS_EVENTS = ['user.changed', 'role.changed'] as const satisfies readonly EventName[];
