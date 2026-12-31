import type { Request, Response } from 'express';
import { sessionLifetimeMs } from './sessions.js';

export function setSessionCookie(
  res: Response,
  token: string,
  { secure }: { secure: boolean },
) {
  res.cookie('session', token, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/',
    maxAge: sessionLifetimeMs,
  });
}

export function readSessionCookie(req: Request) {
  // Tokens are base64url, so the value never needs decoding.
  return /(?:^|;\s*)session=([^;]*)/.exec(req.headers.cookie ?? '')?.[1];
}
