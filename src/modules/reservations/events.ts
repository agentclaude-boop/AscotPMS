import type { EventName } from '@/lib/events';

/** reservation.checked_in/checked_out kommen mit M4. */
export const RESERVATIONS_EVENTS = ['reservation.created', 'reservation.changed', 'reservation.cancelled'] as const satisfies readonly EventName[];
