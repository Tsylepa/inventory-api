import express from 'express';
import { createRegistrationRouter } from './auth/registration-router.js';
import { requireSession } from './auth/require-session.js';
import { createLoginRouter, createSessionRouter } from './auth/router.js';
import type { Database } from './db/client.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { createHealthRouter } from './health/router.js';
import { createInvitationRouter } from './invitations/router.js';
import { createMovementRouter } from './movements/router.js';
import { createProductRouter } from './products/router.js';
import { createUserRouter } from './users/router.js';

export function createApp(
  db: Database,
  {
    cookieSecure = true,
    registrationPageUrl,
  }: { cookieSecure?: boolean; registrationPageUrl?: string } = {},
) {
  const app = express();

  // Public endpoints. Everything after requireSession needs a session.
  app.use(createHealthRouter(db));
  app.use(createLoginRouter(db, { cookieSecure }));
  app.use(createRegistrationRouter(db, { cookieSecure }));

  app.use(requireSession(db));
  app.use(createSessionRouter(db, { cookieSecure }));
  app.use(createInvitationRouter(db, { registrationPageUrl }));
  app.use(createUserRouter(db));
  app.use(createProductRouter(db));
  app.use(createMovementRouter(db));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
