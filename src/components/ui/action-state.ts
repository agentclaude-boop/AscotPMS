/** Ergebnis einer Server Action für die Rückmeldung im Formular (ohne Server-Abhängigkeiten). */
export interface ActionState {
  status: 'idle' | 'success' | 'error';
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Wechselt bei jeder Antwort, damit gleiche Meldungen erneut angezeigt werden. */
  at?: number;
}

export const IDLE: ActionState = { status: 'idle' };
