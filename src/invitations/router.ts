import { Router } from 'express';
import { requireAdministrator } from '../auth/require-administrator.js';
import type { Database } from '../db/client.js';
import {
  createInvitation,
  listPendingInvitations,
  revokeInvitation,
} from './invitations.js';

/** Must be registered after requireSession. */
export function createInvitationRouter(
  db: Database,
  { registrationPageUrl }: { registrationPageUrl?: string },
) {
  const router = Router();

  router.post('/invitations', requireAdministrator, (_req, res) => {
    const invitation = createInvitation(db);
    res.status(201).json({
      ...invitation,
      ...(registrationPageUrl && {
        link: invitationLink(registrationPageUrl, invitation.code),
      }),
    });
  });

  router.get('/invitations', requireAdministrator, (_req, res) => {
    res.json(listPendingInvitations(db));
  });

  router.delete('/invitations/:id', requireAdministrator, (req, res) => {
    if (!revokeInvitation(db, Number(req.params.id))) {
      res.status(404).json({ error: 'No such pending invitation' });
      return;
    }
    res.status(204).end();
  });

  return router;
}

/** Browsers do not send the fragment, so the code stays out of server logs. */
function invitationLink(registrationPageUrl: string, code: string) {
  const link = new URL(registrationPageUrl);
  link.hash = `code=${code}`;
  return link.href;
}
