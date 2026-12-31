import { STATUS_CODES } from 'node:http';
import type { ErrorRequestHandler, RequestHandler } from 'express';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Not found' });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  // Express reports a bad request, such as malformed JSON, as a 4xx error.
  const status = error?.status;
  if (status >= 400 && status < 500 && !res.headersSent) {
    res.status(status).json({ error: STATUS_CODES[status] ?? 'Bad Request' });
    return;
  }

  console.error('Unexpected error:', error);
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(500).json({ error: 'Internal server error' });
};
