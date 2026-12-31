import { eq } from 'drizzle-orm';
import express, { type Response, Router } from 'express';
import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';
import { normalizeUsername } from '../users/credentials.js';
import { hashPassword, verifyPassword } from '../users/password.js';
import { type User, userColumns } from '../users/user.js';
import {
  clearSessionCookie,
  readSessionCookie,
  setSessionCookie,
} from './cookie.js';
import { createLoginThrottle } from './login-throttle.js';
import { createSession, deleteSession } from './sessions.js';

export function createLoginRouter(
  db: Database,
  { cookieSecure }: { cookieSecure: boolean },
) {
  const router = Router();
  const throttle = createLoginThrottle();

  router.post('/login', express.json(), async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'username and password are required' });
      return;
    }

    if (throttle.isBlocked(username)) {
      respondBlocked(res);
      return;
    }

    const user = await authenticate(db, username, password);
    // Concurrent logins may have used up the attempts while this one was
    // checking the password. Its result must then stay unknown to the client.
    if (throttle.isBlocked(username)) {
      respondBlocked(res);
      return;
    }
    if (!user) {
      throttle.recordFailure(username);
      res.status(401).json({ error: 'Invalid username or password' });
      return;
    }

    throttle.reset(username);
    const token = createSession(db, user.id, readSessionCookie(req));
    setSessionCookie(res, token, { secure: cookieSecure });
    res.json(user);
  });

  return router;
}

/** Endpoints for the logged-in user. Must be registered after requireSession. */
export function createSessionRouter(
  db: Database,
  { cookieSecure }: { cookieSecure: boolean },
) {
  const router = Router();

  router.post('/logout', (req, res) => {
    deleteSession(db, readSessionCookie(req)!);
    clearSessionCookie(res, { secure: cookieSecure });
    res.status(204).end();
  });

  router.get('/me', (_req, res) => {
    res.json(res.locals.user);
  });

  return router;
}

function respondBlocked(res: Response) {
  res
    .status(429)
    .json({ error: 'Too many failed login attempts, try again later' });
}

async function authenticate(
  db: Database,
  username: string,
  password: string,
): Promise<User | undefined> {
  const found = db
    .select({ ...userColumns, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.username, normalizeUsername(username)))
    .get();
  if (!found) {
    // Costs as much as a real check, so timing does not reveal usernames.
    await hashPassword(password);
    return;
  }
  const { passwordHash, ...user } = found;
  if (await verifyPassword(password, passwordHash)) return user;
}
