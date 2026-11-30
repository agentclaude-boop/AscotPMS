'use client';

import { createContext, useActionState, useContext, useEffect, useRef, type ReactNode } from 'react';
import { IDLE, type ActionState } from './action-state';
import type { ButtonProps } from './button';
import { cn } from './cn';
import { Field } from './field';
import { FormStatus } from './form-status';
import { SubmitButton } from './submit-button';

type FormAction = (state: ActionState, formData: FormData) => Promise<ActionState>;

const FormStateContext = createContext<ActionState>(IDLE);

/** Feldfehler des umgebenden ActionForm. */
export function useFieldError(name: string): string | undefined {
  return useContext(FormStateContext).fieldErrors?.[name];
}

interface ActionFormProps {
  action: FormAction;
  children?: ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  confirmMessage?: string;
  variant?: ButtonProps['variant'];
  className?: string;
  /** Formular nach Erfolg leeren (z. B. „Neu anlegen“) */
  resetOnSuccess?: boolean;
  testId?: string;
  /** Knopf und Meldung in einer Zeile neben den Feldern */
  inline?: boolean;
}

/** Formular mit Server Action, Rückmeldung und Feldfehlern. */
export function ActionForm({ action, children, submitLabel, pendingLabel, confirmMessage, variant, className, resetOnSuccess, testId, inline }: ActionFormProps) {
  const [state, formAction] = useActionState(action, IDLE);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state.status === 'success') ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <FormStateContext.Provider value={state}>
      <form ref={ref} action={formAction} className={cn(inline ? 'flex flex-wrap items-end gap-3' : 'flex flex-col gap-4', className)} data-testid={testId}>
        {children}
        <div className={cn('flex items-center gap-3', !inline && 'flex-wrap')}>
          <SubmitButton variant={variant} pendingLabel={pendingLabel} confirmMessage={confirmMessage}>
            {submitLabel}
          </SubmitButton>
          {inline ? <FormStatus state={state} /> : null}
        </div>
        {inline ? null : <FormStatus state={state} />}
      </form>
    </FormStateContext.Provider>
  );
}

/** Beschriftetes Feld, das seinen Fehler aus dem ActionForm liest. */
export function FormField({ name, id, label, hint, className, children }: { name: string; id?: string; label: string; hint?: string; className?: string; children: ReactNode }) {
  const error = useFieldError(name);
  return (
    <Field id={id ?? name} label={label} error={error} hint={hint} className={className}>
      {children}
    </Field>
  );
}
