import request from 'supertest';
import { expect } from 'vitest';
import type { createApp } from './app.js';

type App = ReturnType<typeof createApp>;

export const administrator = {
  username: 'boss',
  password: 'correct horse battery',
};
export const employee = {
  username: 'worker',
  password: 'a long enough password',
};

/**
 * Returns the `name=value` part of the session cookie, or an empty string if
 * the response sets no cookie.
 */
export function cookieFrom(response: request.Response): string {
  return response.headers['set-cookie']?.[0].split(';')[0] ?? '';
}

/** Logs in and returns the session cookie. */
export async function loginCookie(app: App, credentials = administrator) {
  const response = await request(app).post('/login').send(credentials);
  expect(response.status).toBe(200);
  return cookieFrom(response);
}

/** Registers the employee by invitation and returns the response. */
export async function registerEmployee(app: App, administratorCookie: string) {
  const invitation = await request(app)
    .post('/invitations')
    .set('Cookie', administratorCookie);
  const response = await request(app)
    .post('/register')
    .send({ ...employee, code: invitation.body.code });
  expect(response.status).toBe(201);
  return response;
}
