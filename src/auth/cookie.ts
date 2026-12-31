import type { CookieOptions, Request, Response } from 'express';
import { sessionLifetimeMs } from './sessions.js';

const cookieName = 'session';
const cookiePattern = new RegExp(`(?:^|;\\s*)${cookieName}=([^;]*)`);

export function setSessionCookie(
  res: Response,
  token: string,
  { secure }: { secure: boolean },
) {
  res.cookie(cookieName, token, {
    ...cookieOptions(secure),
    maxAge: sessionLifetimeMs,
  });
}

export function clearSessionCookie(
  res: Response,
  { secure }: { secure: boolean },
) {
  res.clearCookie(cookieName, cookieOptions(secure));
}

export function readSessionCookie(req: Request) {
  // Tokens are base64url, so the value never needs decoding.
  return cookiePattern.exec(req.headers.cookie ?? '')?.[1];
}

function cookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'strict', path: '/' };
}
