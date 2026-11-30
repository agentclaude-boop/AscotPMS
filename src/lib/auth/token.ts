import { createHash, randomBytes, randomInt } from 'node:crypto';

/** Sitzungs-Token für das Cookie; gespeichert wird nur der SHA-256-Hash (D-029). */
export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Einmal-Passwort ohne verwechselbare Zeichen (0/O, 1/l/I). */
export function generateOneTimePassword(length = 12): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) result += alphabet[randomInt(alphabet.length)];
  return result;
}

export const SESSION_COOKIE = 'ascot_session';
