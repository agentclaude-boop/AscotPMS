import { unstable_rethrow } from 'next/navigation';
import { DomainError, PermissionDeniedError, ValidationError } from '@/lib/errors';
import { t, tDynamic, type MessageKey } from '@/lib/i18n';
import { logger } from '@/lib/logger';

import type { ActionState } from '@/components/ui/action-state';

export type { ActionState } from '@/components/ui/action-state';

export function errorState(error: unknown): ActionState {
  unstable_rethrow(error); // redirect() und notFound() von Next.js durchreichen
  if (error instanceof ValidationError) {
    return {
      status: 'error',
      message: t('errors.validation'),
      fieldErrors: Object.fromEntries(Object.entries(error.fieldErrors).map(([k, v]) => [k, t(v)])),
      at: Date.now(),
    };
  }
  if (error instanceof PermissionDeniedError) {
    return {
      status: 'error',
      message: t('errors.permissionDenied', { permission: tDynamic(`permissions.codes.${error.permission.replace(/\./g, '_')}`) }),
      at: Date.now(),
    };
  }
  if (error instanceof DomainError) {
    return { status: 'error', message: t(error.messageKey, error.params), at: Date.now() };
  }
  logger.error('Unerwarteter Fehler in einer Aktion', error);
  return { status: 'error', message: t('errors.unexpected'), at: Date.now() };
}

/** Führt eine Aktion aus und übersetzt Erfolg oder Fehler in eine deutsche Rückmeldung. */
export async function handleAction(fn: () => unknown, successKey: MessageKey, params?: Record<string, string | number>): Promise<ActionState> {
  try {
    await fn();
    return { status: 'success', message: t(successKey, params), at: Date.now() };
  } catch (error) {
    return errorState(error);
  }
}

export function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

export function formObject(formData: FormData, names: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.map((n) => [n, formText(formData, n)]));
}

/** Häkchen: vorhanden = true. */
export function formFlag(formData: FormData, name: string): boolean {
  return formData.get(name) !== null;
}

/** Summe gesetzter Bits aus mehreren Häkchen gleichen Namens (z. B. Wochentage). */
export function formMask(formData: FormData, name: string): number {
  return formData.getAll(name).reduce<number>((mask, v) => mask | Number(v), 0);
}
