import type { z } from 'zod';
import { ValidationError } from './errors';
import type { MessageKey } from './i18n';

/** Zod-Fehler → Meldungen je Feld (erstes Problem je Feld). */
export function fieldErrorsFrom(error: z.ZodError, messages: Partial<Record<string, MessageKey>> = {}): Record<string, MessageKey> {
  const result: Record<string, MessageKey> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? 'form');
    result[field] ??= messages[field] ?? 'errors.invalidValue';
  }
  return result;
}

/** Prüft input gegen schema; bei Fehlern ValidationError mit Feldmeldungen. */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown, messages: Partial<Record<string, MessageKey>> = {}): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ValidationError(fieldErrorsFrom(parsed.error, messages));
  return parsed.data;
}
