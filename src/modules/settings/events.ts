import type { EventName } from '@/lib/events';

export const SETTINGS_EVENTS = ['settings.changed', 'backup.completed'] as const satisfies readonly EventName[];
