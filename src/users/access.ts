import { eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { sessions, users } from '../db/schema.js';
import { userColumns } from './user.js';

export function listUsers(db: Database) {
  return db
    .select({ ...userColumns, disabled: users.disabled })
    .from(users)
    .orderBy(users.id)
    .all();
}

/**
 * Disables an employee and deletes all of their sessions. Returns why it was
 * refused, or undefined if the employee is now disabled.
 */
export function disableUser(
  db: Database,
  id: number,
): 'unknown user' | 'administrator' | undefined {
  return db.transaction(
    (tx) => {
      const user = tx
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, id))
        .get();
      if (!user) return 'unknown user';
      if (user.role === 'administrator') return 'administrator';

      tx.update(users).set({ disabled: true }).where(eq(users.id, id)).run();
      tx.delete(sessions).where(eq(sessions.userId, id)).run();
    },
    { behavior: 'immediate' },
  );
}

/** Returns false if there is no such user. */
export function enableUser(db: Database, id: number) {
  const { changes } = db
    .update(users)
    .set({ disabled: false })
    .where(eq(users.id, id))
    .run();
  return changes > 0;
}
