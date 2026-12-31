import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte, or } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { sessions, users } from '../db/schema.js';
import { type User, userColumns } from '../users/user.js';

export const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

/**
 * Creates a session and returns its token, which is not stored anywhere.
 * Also deletes all expired sessions and the one this browser had before.
 * Accepts a transaction too, to create the session together with other changes.
 */
export function createSession(
  db: Pick<Database, 'transaction'>,
  userId: number,
  previousToken: string | undefined,
) {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();

  db.transaction((tx) => {
    tx.delete(sessions)
      .where(
        or(
          lte(sessions.expiresAt, new Date(now)),
          previousToken
            ? eq(sessions.tokenHash, hashToken(previousToken))
            : undefined,
        ),
      )
      .run();
    tx.insert(sessions)
      .values({
        tokenHash: hashToken(token),
        userId,
        expiresAt: new Date(now + sessionLifetimeMs),
      })
      .run();
  });
  return token;
}

/** Finds the user of a session that exists and has not expired. */
export function findSessionUser(db: Database, token: string): User | undefined {
  return db
    .select(userColumns)
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .get();
}

export function deleteSession(db: Database, token: string) {
  db.delete(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)))
    .run();
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
