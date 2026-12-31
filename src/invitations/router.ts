import { Router } from 'express';
import { requireAdministrator } from '../auth/require-administrator.js';
import type { Database } from '../db/client.js';
import { createInvitation } from './invitations.js';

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

  return router;
}

/** Browsers do not send the fragment, so the code stays out of server logs. */
function invitationLink(registrationPageUrl: string, code: string) {
  const link = new URL(registrationPageUrl);
  link.hash = `code=${code}`;
  return link.href;
}
