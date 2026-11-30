/**
 * Ereignisbus. Module reden über Ereignisse statt über Direktaufrufe (CLAUDE.md).
 * Ereignisse werden während der Transaktion gesammelt und erst nach dem Commit zugestellt;
 * bei Rollback wird nichts zugestellt.
 *
 * Jedes Modul ergänzt seine Ereignisse in EventMap, wenn es sie zum ersten Mal auslöst.
 */
export interface EventMap {
  'settings.changed': { key: string };
  'user.changed': { userId: string; action: string };
  'role.changed': { roleId: string };
  'backup.completed': { runId: string; status: 'ok' | 'failed' };
  'room.changed': { roomId: string };
  'article.changed': { articleId: string };
  'guest.changed': { guestId: string };
  'pricelist.changed': { pricelistId: string };
  'reservation.created': { reservationId: string };
  'reservation.changed': { reservationId: string; action: string };
  'reservation.cancelled': { reservationId: string };
}

export type EventName = keyof EventMap;
export type EventHandler<N extends EventName> = (payload: EventMap[N]) => void;

type AnyHandler = (payload: unknown) => void;

export class EventBus {
  private handlers = new Map<EventName, Set<AnyHandler>>();

  constructor(private readonly onHandlerError: (error: unknown, name: EventName) => void = () => {}) {}

  subscribe<N extends EventName>(name: N, handler: EventHandler<N>): () => void {
    const set = this.handlers.get(name) ?? new Set<AnyHandler>();
    set.add(handler as AnyHandler);
    this.handlers.set(name, set);
    return () => set.delete(handler as AnyHandler);
  }

  publish<N extends EventName>(name: N, payload: EventMap[N]): void {
    for (const handler of this.handlers.get(name) ?? []) {
      try {
        handler(payload);
      } catch (error) {
        // Ein fehlerhafter Empfänger darf den bereits festgeschriebenen Vorgang nicht stören.
        this.onHandlerError(error, name);
      }
    }
  }
}

/** Sammelt Ereignisse einer Transaktion. */
export class EventCollector {
  private pending: { name: EventName; payload: unknown }[] = [];

  emit<N extends EventName>(name: N, payload: EventMap[N]): void {
    this.pending.push({ name, payload });
  }

  flush(bus: EventBus): void {
    const events = this.pending;
    this.pending = [];
    for (const event of events) bus.publish(event.name, event.payload as never);
  }

  discard(): void {
    this.pending = [];
  }

  get size(): number {
    return this.pending.length;
  }
}

/** Prozessweiter Bus der Anwendung. */
export const eventBus = new EventBus((error, name) => {
  console.error(`[events] Fehler in Empfänger für ${name}`, error);
});
