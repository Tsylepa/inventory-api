import { type Response, Router } from 'express';
import { requireAdministrator } from '../auth/require-administrator.js';
import type { Database } from '../db/client.js';
import { disableUser, enableUser, listUsers } from './access.js';

/** Must be registered after requireSession. */
export function createUserRouter(db: Database) {
  const router = Router();

  router.get('/users', requireAdministrator, (_req, res) => {
    res.json(listUsers(db));
  });

  router.post('/users/:id/disable', requireAdministrator, (req, res) => {
    const refusal = disableUser(db, Number(req.params.id));
    if (refusal === 'unknown user') {
      respondUnknownUser(res);
      return;
    }
    if (refusal === 'administrator') {
      res.status(409).json({ error: 'The administrator cannot be disabled' });
      return;
    }
    res.status(204).end();
  });

  router.post('/users/:id/enable', requireAdministrator, (req, res) => {
    if (!enableUser(db, Number(req.params.id))) {
      respondUnknownUser(res);
      return;
    }
    res.status(204).end();
  });

  return router;
}

function respondUnknownUser(res: Response) {
  res.status(404).json({ error: 'No such user' });
}
