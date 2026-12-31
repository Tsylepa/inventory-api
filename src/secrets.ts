import { createHash, randomBytes } from 'node:crypto';

/** Creates 256 random bits, for a session token or an invitation code. */
export function createSecret() {
  return randomBytes(32).toString('base64url');
}

/** The only form in which a secret is stored in the database. */
export function hashSecret(secret: string) {
  return createHash('sha256').update(secret).digest('hex');
}
