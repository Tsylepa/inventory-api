import express from 'express';
import { requireSession } from './auth/require-session.js';
import { createLoginRouter, createSessionRouter } from './auth/router.js';
import type { Database } from './db/client.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { createHealthRouter } from './health/router.js';

export function createApp(db: Database, { cookieSecure = true } = {}) {
  const app = express();

  // Public endpoints. Everything after requireSession needs a session.
  app.use(createHealthRouter(db));
  app.use(createLoginRouter(db, { cookieSecure }));

  app.use(requireSession(db));
  app.use(createSessionRouter(db, { cookieSecure }));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
