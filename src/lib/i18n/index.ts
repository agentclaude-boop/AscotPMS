import de from '@/i18n/de.json';
import type { MessageParams } from '../errors';

type Messages = typeof de;

/** Alle Blatt-Schlüssel als Pfad, z. B. "nav.cockpit". Ein Tippfehler ist ein Typfehler. */
type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type MessageKey = Leaves<Messages>;

function lookup(key: string): string | undefined {
  let node: unknown = de;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/** Oberflächentext aus src/i18n/de.json; {name} wird durch params.name ersetzt. */
export function t(key: MessageKey, params: MessageParams = {}): string {
  const template = lookup(key) ?? key;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** Für Schlüssel, die erst zur Laufzeit feststehen (z. B. Rechte-Codes). */
export function tDynamic(key: string, params: MessageParams = {}): string {
  return t(key as MessageKey, params);
}

export function hasMessage(key: string): boolean {
  return lookup(key) !== undefined;
}
