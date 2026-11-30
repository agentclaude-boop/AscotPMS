import type { MessageKey } from './i18n';

export type MessageParams = Record<string, string | number>;

/** Fachlicher Fehler; die Oberfläche zeigt den deutschen Text zum Schlüssel. */
export class DomainError extends Error {
  constructor(
    public readonly messageKey: MessageKey,
    public readonly params: MessageParams = {},
  ) {
    super(messageKey);
    this.name = 'DomainError';
  }
}

export class PermissionDeniedError extends DomainError {
  constructor(public readonly permission: string) {
    super('errors.permissionDenied', { permission });
    this.name = 'PermissionDeniedError';
  }
}

export class NotAuthenticatedError extends DomainError {
  constructor() {
    super('errors.notAuthenticated');
    this.name = 'NotAuthenticatedError';
  }
}

export class NotFoundError extends DomainError {
  constructor(entity: string) {
    super('errors.notFound', { entity });
    this.name = 'NotFoundError';
  }
}

/** Eingabefehler mit Meldungen je Feld (Feldname → Textschlüssel). */
export class ValidationError extends DomainError {
  constructor(public readonly fieldErrors: Record<string, MessageKey>) {
    super('errors.validation');
    this.name = 'ValidationError';
  }
}
