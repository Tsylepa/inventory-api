import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { sessions, users } from '../db/schema.js';
import { type User, userColumns } from '../users/user.js';

export const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

/** Creates a session and returns its token, which is not stored anywhere. */
export function createSession(db: Database, userId: number) {
  const token = randomBytes(32).toString('base64url');
  db.insert(sessions)
    .values({
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + sessionLifetimeMs),
    })
    .run();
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

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
