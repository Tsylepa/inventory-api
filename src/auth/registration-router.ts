import { eq } from 'drizzle-orm';
import express, { type Response, Router } from 'express';
import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';
import {
  findPendingInvitation,
  markInvitationUsed,
} from '../invitations/invitations.js';
import {
  normalizeUsername,
  passwordProblem,
  usernameProblem,
} from '../users/credentials.js';
import { hashPassword } from '../users/password.js';
import { userColumns } from '../users/user.js';
import { readSessionCookie, setSessionCookie } from './cookie.js';
import { createSession } from './sessions.js';

type Refusal = 'invalid code' | 'username taken';

export function createRegistrationRouter(
  db: Database,
  { cookieSecure }: { cookieSecure: boolean },
) {
  const router = Router();

  router.post('/register', express.json(), async (req, res) => {
    const { code, username, password } = req.body ?? {};
    if (
      typeof code !== 'string' ||
      typeof username !== 'string' ||
      typeof password !== 'string'
    ) {
      res
        .status(400)
        .json({ error: 'code, username and password are required' });
      return;
    }
    const badUsername = usernameProblem(username);
    if (badUsername) {
      res.status(400).json({ error: `username ${badUsername}` });
      return;
    }
    const badPassword = passwordProblem(password);
    if (badPassword) {
      res.status(400).json({ error: `password ${badPassword}` });
      return;
    }

    // Checked before hashing too, so that only a valid code costs a hash.
    const refusal = findRefusal(db, code, username);
    if (refusal) {
      respondRefused(res, refusal);
      return;
    }

    const passwordHash = await hashPassword(password);
    const result = registerEmployee(db, {
      code,
      username,
      passwordHash,
      previousToken: readSessionCookie(req),
    });
    if (result.refusal) {
      respondRefused(res, result.refusal);
      return;
    }

    setSessionCookie(res, result.token, { secure: cookieSecure });
    res.status(201).json(result.user);
  });

  return router;
}

/** The code comes first, so that without one usernames are not revealed. */
function findRefusal(
  db: Pick<Database, 'select'>,
  code: string,
  username: string,
): Refusal | undefined {
  if (!findPendingInvitation(db, code)) return 'invalid code';

  const existing = db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, normalizeUsername(username)))
    .get();
  if (existing) return 'username taken';
}

/**
 * Creates the employee and the session and uses up the invitation, all or
 * nothing. Checks the code and the username again, because they may have
 * changed while the password was being hashed.
 */
function registerEmployee(
  db: Database,
  {
    code,
    username,
    passwordHash,
    previousToken,
  }: {
    code: string;
    username: string;
    passwordHash: string;
    previousToken: string | undefined;
  },
) {
  return db.transaction(
    (tx) => {
      const refusal = findRefusal(tx, code, username);
      if (refusal) return { refusal } as const;

      markInvitationUsed(tx, code);
      const user = tx
        .insert(users)
        .values({
          username: normalizeUsername(username),
          passwordHash,
          role: 'employee',
        })
        .returning(userColumns)
        .get();
      return { user, token: createSession(tx, user.id, previousToken) };
    },
    { behavior: 'immediate' },
  );
}

function respondRefused(res: Response, refusal: Refusal) {
  if (refusal === 'invalid code') {
    res.status(403).json({ error: 'Invalid invitation code' });
  } else {
    res.status(409).json({ error: 'Username is taken' });
  }
}
