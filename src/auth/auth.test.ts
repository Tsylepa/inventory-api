import request from 'supertest';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../app.js';
import { sessions } from '../db/schema.js';
import { createTestDatabase } from '../test-database.js';
import { ensureAdministrator } from '../users/administrator.js';

const credentials = { username: 'Boss', password: 'correct horse battery' };
const administrator = { id: 1, username: 'boss', role: 'administrator' };

let database: ReturnType<typeof createTestDatabase>;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  database = createTestDatabase();
  await ensureAdministrator(database.db, credentials);
  app = createApp(database.db);
});
afterEach(() => {
  vi.useRealTimers();
  database.cleanup();
});

function login(body: object = credentials) {
  return request(app).post('/login').send(body);
}

function cookieFrom(response: request.Response) {
  return response.headers['set-cookie'][0].split(';')[0];
}

/** Logs in and returns the `name=value` part of the session cookie. */
async function loginCookie() {
  const response = await login();
  expect(response.status).toBe(200);
  return cookieFrom(response);
}

function me(cookie: string) {
  return request(app).get('/me').set('Cookie', cookie);
}

test('the administrator logs in and sees who is logged in', async () => {
  const response = await login();

  expect(response.status).toBe(200);
  expect(response.body).toEqual(administrator);

  const current = await me(cookieFrom(response));
  expect(current.status).toBe(200);
  expect(current.body).toEqual(administrator);
});

test.each([
  ['no cookie', ''],
  ['a forged token', 'session=forged'],
  ['an empty token', 'session='],
])('a request with %s responds 401', async (_case, cookie) => {
  const response = await me(cookie);

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: 'Authentication required' });
});

test('an unknown path responds 401 without a session and 404 with one', async () => {
  const anonymous = await request(app).get('/unknown');
  expect(anonymous.status).toBe(401);

  const authenticated = await request(app)
    .get('/unknown')
    .set('Cookie', await loginCookie());
  expect(authenticated.status).toBe(404);
  expect(authenticated.body).toEqual({ error: 'Not found' });
});

test('public endpoints work with an invalid cookie', async () => {
  const health = await request(app)
    .get('/health')
    .set('Cookie', 'session=forged');
  expect(health.status).toBe(200);

  const loggedIn = await login().set('Cookie', 'session=forged');
  expect(loggedIn.status).toBe(200);
});

test('a session expires seven days after login even if it is used', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  const cookie = await loginCookie();

  vi.setSystemTime(new Date('2030-01-07T23:59:59Z'));
  expect((await me(cookie)).status).toBe(200);

  vi.setSystemTime(new Date('2030-01-08T00:00:00Z'));
  expect((await me(cookie)).status).toBe(401);
});

test('deleting a session from the database invalidates its token', async () => {
  const cookie = await loginCookie();
  database.db.delete(sessions).run();

  expect((await me(cookie)).status).toBe(401);
});

test('values stored in the database do not work as session tokens', async () => {
  await loginCookie();
  const [stored] = database.db.select().from(sessions).all();

  expect((await me(`session=${stored.tokenHash}`)).status).toBe(401);
});

test('the username is case-insensitive', async () => {
  const response = await login({ ...credentials, username: 'bOSS' });

  expect(response.status).toBe(200);
});

test('a wrong password and an unknown username give the same 401', async () => {
  const wrongPassword = await login({ ...credentials, password: 'wrong' });
  const unknownUser = await login({ ...credentials, username: 'nobody' });

  expect(wrongPassword.status).toBe(401);
  expect(wrongPassword.body).toEqual({ error: 'Invalid username or password' });
  expect(wrongPassword.headers['set-cookie']).toBeUndefined();
  expect(unknownUser.status).toBe(401);
  expect(unknownUser.body).toEqual(wrongPassword.body);
});

test.each([
  ['invalid JSON', '{'],
  ['no password', '{"username":"boss"}'],
  ['a username that is not a string', '{"username":1,"password":"x"}'],
  ['an array', '[]'],
  ['no body', undefined],
])('a login with %s responds 400', async (_case, body) => {
  const response = await request(app)
    .post('/login')
    .set('Content-Type', 'application/json')
    .send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test('the session cookie is protected and lasts seven days', async () => {
  const response = await login();

  const [, ...attributes] = response.headers['set-cookie'][0].split('; ');
  expect(attributes).toEqual(
    expect.arrayContaining([
      'Max-Age=604800',
      'Path=/',
      'HttpOnly',
      'Secure',
      'SameSite=Strict',
    ]),
  );
  expect(attributes.join()).not.toContain('Domain');
});

test('the cookie works over plain HTTP when Secure is turned off', async () => {
  app = createApp(database.db, { cookieSecure: false });
  const response = await login();

  expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
  expect(response.headers['set-cookie'][0]).not.toContain('Secure');
});
