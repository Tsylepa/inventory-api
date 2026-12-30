import express from 'express';
import type { Database } from './db/client.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { createHealthRouter } from './health/router.js';

export function createApp(db: Database) {
  const app = express();

  app.use(createHealthRouter(db));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
