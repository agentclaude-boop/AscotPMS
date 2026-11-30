import { NotAuthenticatedError, PermissionDeniedError } from '../errors';
import type { Actor, ServiceContext } from '../service/context';
import type { Permission } from './codes';

export function can(actor: Actor | null | undefined, permission: Permission): boolean {
  if (!actor) return false;
  if (actor.kind === 'system') return true;
  return actor.permissions.has(permission);
}

/** Erste Zeile jedes schreibenden Service: Recht prüfen, sonst Abbruch. */
export function requirePermission(ctx: ServiceContext, permission: Permission): void {
  if (!can(ctx.actor, permission)) throw new PermissionDeniedError(permission);
}

/**
 * Für Funktionen, die jeder angemeldete Benutzer nutzen darf. Ein Benutzer, der sein
 * Einmal-Passwort noch nicht geändert hat, gilt hier als nicht angemeldet.
 */
export function requireAuthenticated(ctx: ServiceContext): void {
  if (ctx.actor.kind === 'user' && ctx.actor.mustChangePassword) throw new NotAuthenticatedError();
}
