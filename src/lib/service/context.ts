import type { Db, Tx } from '../db/client';
import { EventCollector, eventBus, type EventBus } from '../events';
import type { Permission } from '../permissions/codes';
import { systemClock, type Clock } from '../time';

export interface UserActor {
  kind: 'user';
  userId: string;
  login: string;
  displayName: string;
  roleId: string;
  roleName: string;
  permissions: ReadonlySet<Permission>;
  /** Nach Einmal-Passwort oder Reset: bis zum Wechsel keine Rechte außer Passwort ändern. */
  mustChangePassword: boolean;
}

/** Interne Vorgänge (Seed, Backup-Job, Migration). Haben alle Rechte, Audit ohne Benutzer. */
export interface SystemActor {
  kind: 'system';
  name: string;
}

export type Actor = UserActor | SystemActor;

/** Alles, was ein Service braucht. Kein Next.js: Services bleiben mit Vitest testbar. */
export interface ServiceContext {
  tx: Tx;
  actor: Actor;
  ip: string | null;
  now: Clock;
  events: EventCollector;
}

export interface RunOptions {
  actor: Actor;
  ip?: string | null;
  now?: Clock;
  bus?: EventBus;
}

/**
 * Führt eine Service-Funktion in genau einer Transaktion aus. Ereignisse werden nach dem
 * Commit zugestellt; wirft die Funktion, wird zurückgerollt und nichts zugestellt.
 */
export function runService<T>(db: Db, options: RunOptions, fn: (ctx: ServiceContext) => T): T {
  const events = new EventCollector();
  const result = db.transaction((tx) => {
    const value = fn({
      tx,
      actor: options.actor,
      ip: options.ip ?? null,
      now: options.now ?? systemClock,
      events,
    });
    if (value instanceof Promise) {
      throw new Error('Service-Funktionen sind synchron (better-sqlite3-Transaktion).');
    }
    return value;
  });
  events.flush(options.bus ?? eventBus);
  return result;
}

export function systemActor(name: string): SystemActor {
  return { kind: 'system', name };
}

export function actorUserId(actor: Actor): string | null {
  return actor.kind === 'user' ? actor.userId : null;
}
