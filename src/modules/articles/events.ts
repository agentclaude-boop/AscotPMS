import type { EventName } from '@/lib/events';

export const ARTICLES_EVENTS = ['article.changed'] as const satisfies readonly EventName[];
