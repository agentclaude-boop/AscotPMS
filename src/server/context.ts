import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE } from '@/lib/auth/token';
import { NotAuthenticatedError } from '@/lib/errors';
import { runService, type ServiceContext, type UserActor } from '@/lib/service/context';
import { authenticate } from '@/modules/users';
import { getDb } from './db';

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** IP aus dem Kopf, den der eigene Server setzt (scripts/service/run.mjs überschreibt ihn). */
export async function requestIp(): Promise<string | null> {
  const forwarded = (await headers()).get('x-forwarded-for');
  return forwarded?.split(',')[0]?.trim() || null;
}

/** Angemeldeter Benutzer dieser Anfrage (einmal je Anfrage ermittelt). */
export const currentActor = cache(async (): Promise<UserActor | null> => {
  const token = await sessionToken();
  if (!token) return null;
  const db = getDb();
  return db.transaction((tx) => authenticate(tx, token, new Date()));
});

/**
 * Für Seiten: ohne Anmeldung zur Anmeldeseite; mit Einmal-Passwort nur die Kontoseite.
 */
export async function requirePageUser(options: { allowPasswordChange?: boolean } = {}): Promise<UserActor> {
  const actor = await currentActor();
  if (!actor) redirect('/login');
  if (actor.mustChangePassword && !options.allowPasswordChange) redirect('/account');
  return actor;
}

/** Führt eine Service-Funktion als angemeldeter Benutzer in einer Transaktion aus. */
export async function withService<T>(fn: (ctx: ServiceContext) => T): Promise<T> {
  const actor = await currentActor();
  if (!actor) throw new NotAuthenticatedError();
  return runService(getDb(), { actor, ip: await requestIp() }, fn);
}
