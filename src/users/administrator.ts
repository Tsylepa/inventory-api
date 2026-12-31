import { eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';
import {
  normalizeUsername,
  passwordProblem,
  usernameProblem,
} from './credentials.js';
import { hashPassword } from './password.js';

/** Creates the administrator, or does nothing if there already is one. */
export async function ensureAdministrator(
  db: Database,
  { username, password }: { username?: string; password?: string },
) {
  const existing = db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, 'administrator'))
    .get();
  if (existing) return;

  if (!username || !password) {
    throw new Error(
      'There is no administrator yet: set ADMIN_USERNAME and ADMIN_PASSWORD to create one',
    );
  }
  const badUsername = usernameProblem(username);
  if (badUsername) throw new Error(`ADMIN_USERNAME ${badUsername}`);
  const badPassword = passwordProblem(password);
  if (badPassword) throw new Error(`ADMIN_PASSWORD ${badPassword}`);

  const passwordHash = await hashPassword(password);
  db.insert(users)
    .values({
      username: normalizeUsername(username),
      passwordHash,
      role: 'administrator',
    })
    .run();
}
