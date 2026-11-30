import { hashSync, verifySync, type Algorithm } from '@node-rs/argon2';

/** Argon2id (SPEC 9). Parameter nach OWASP-Empfehlung: 19 MiB, 2 Durchläufe. */
const OPTIONS = {
  algorithm: 2 as Algorithm, // Argon2id (const enum, mit isolatedModules nicht direkt nutzbar)
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export const MIN_PASSWORD_LENGTH = 8;

export function hashPassword(password: string): string {
  return hashSync(password, OPTIONS);
}

export function verifyPassword(hash: string, password: string): boolean {
  try {
    return verifySync(hash, password);
  } catch {
    return false;
  }
}
