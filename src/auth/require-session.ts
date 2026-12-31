import type { RequestHandler } from 'express';
import type { Database } from '../db/client.js';
import type { User } from '../users/user.js';
import { readSessionCookie } from './cookie.js';
import { findSessionUser } from './sessions.js';

declare module 'express-serve-static-core' {
  interface Locals {
    /** The logged-in user. Set only for routes registered after requireSession. */
    user: User;
  }
}

export function requireSession(db: Database): RequestHandler {
  return (req, res, next) => {
    const token = readSessionCookie(req);
    const user = token && findSessionUser(db, token);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    res.locals.user = user;
    next();
  };
}
