import type { RequestHandler } from 'express';

/** Must be used after requireSession. */
export const requireAdministrator: RequestHandler = (_req, res, next) => {
  if (res.locals.user.role !== 'administrator') {
    res.status(403).json({ error: 'Only the administrator can do this' });
    return;
  }
  next();
};
