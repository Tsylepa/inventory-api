import { eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { sessions, users } from '../db/schema.js';
import { normalizeUsername, passwordProblem } from './credentials.js';
import { hashPassword } from './password.js';

/**
 * Replaces a user's password and deletes all of their sessions. Throws and
 * changes nothing if the password is invalid or there is no such user.
 */
export async function resetPassword(
  db: Database,
  username: string,
  password: string,
) {
  const badPassword = passwordProblem(password);
  if (badPassword) throw new Error(`The password ${badPassword}`);

  const passwordHash = await hashPassword(password);
  db.transaction(
    (tx) => {
      const user = tx
        .update(users)
        .set({ passwordHash })
        .where(eq(users.username, normalizeUsername(username)))
        .returning({ id: users.id })
        .get();
      if (!user) throw new Error(`There is no user "${username}"`);

      tx.delete(sessions).where(eq(sessions.userId, user.id)).run();
    },
    { behavior: 'immediate' },
  );
}
