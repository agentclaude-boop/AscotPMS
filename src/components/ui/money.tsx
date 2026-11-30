import { formatCents } from '@/lib/money';
import { cn } from './cn';

/** Betrag rechtsbündig mit Tabellenziffern. */
export function Money({ cents, className, missing }: { cents: number | null | undefined; className?: string; missing?: string }) {
  if (cents === null || cents === undefined) return <span className={cn('num text-muted', className)}>{missing ?? '–'}</span>;
  return <span className={cn('num whitespace-nowrap', className)}>{formatCents(cents)}</span>;
}
