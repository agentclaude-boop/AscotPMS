'use client';

import type { ActionState } from './action-state';
import { cn } from './cn';

/** Rückmeldung nach jeder Aktion; liest Screenreadern vor. */
export function FormStatus({ state, className }: { state: ActionState; className?: string }) {
  if (state.status === 'idle' || !state.message) return <p role="status" className="sr-only" />;
  return (
    <p
      key={state.at}
      role={state.status === 'error' ? 'alert' : 'status'}
      className={cn('rounded-md px-3 py-2 text-sm', state.status === 'error' ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success', className)}
    >
      {state.message}
    </p>
  );
}
