import request from 'supertest';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../app.js';
import { sessions, users } from '../db/schema.js';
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

function logout(cookie: string) {
  return request(app).post('/logout').set('Cookie', cookie);
}

test('logout ends only the current session and clears the cookie', async () => {
  const tablet = await loginCookie();
  const computer = await loginCookie();

  const response = await logout(tablet);

  expect(response.status).toBe(204);
  const [value, ...attributes] = response.headers['set-cookie'][0].split('; ');
  expect(value).toBe('session=');
  expect(attributes).toEqual(
    expect.arrayContaining([
      'Path=/',
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
      'HttpOnly',
      'Secure',
      'SameSite=Strict',
    ]),
  );
  expect((await me(tablet)).status).toBe(401);
  expect((await me(computer)).status).toBe(200);
});

test('logout without a valid session responds 401', async () => {
  const cookie = await loginCookie();
  await logout(cookie);

  expect((await logout(cookie)).status).toBe(401);
  expect((await logout('')).status).toBe(401);
});

test('logging in again replaces the session of the same browser', async () => {
  const previous = await loginCookie();
  const otherDevice = await loginCookie();

  const response = await login().set('Cookie', previous);

  expect((await me(cookieFrom(response))).status).toBe(200);
  expect((await me(previous)).status).toBe(401);
  expect((await me(otherDevice)).status).toBe(200);
});

test('a failed login keeps the current session', async () => {
  const cookie = await loginCookie();

  const response = await login({ ...credentials, password: 'wrong' }).set(
    'Cookie',
    cookie,
  );

  expect(response.status).toBe(401);
  expect((await me(cookie)).status).toBe(200);
});

// Removal of expired sessions is not visible through the API, so this test
// looks at the table.
test('login removes the expired sessions of all users', async () => {
  const [employee] = database.db
    .insert(users)
    .values({ username: 'worker', passwordHash: 'unused', role: 'employee' })
    .returning()
    .all();
  database.db
    .insert(sessions)
    .values([
      { tokenHash: 'expired-1', userId: 1, expiresAt: new Date(0) },
      { tokenHash: 'expired-2', userId: employee.id, expiresAt: new Date(0) },
      {
        tokenHash: 'active',
        userId: employee.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    ])
    .run();

  await loginCookie();

  const remaining = database.db.select().from(sessions).all();
  expect(remaining).toHaveLength(2);
  expect(remaining.map((session) => session.tokenHash)).toContain('active');
});

async function failLogin(times: number, username = credentials.username) {
  for (let attempt = 0; attempt < times; attempt++) {
    const response = await login({ username, password: 'wrong' });
    expect(response.status).toBe(401);
  }
}

test('five failed logins block the username until 15 minutes have passed', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  await failLogin(1);
  vi.setSystemTime(new Date('2030-01-01T00:10:00Z'));
  await failLogin(4);

  const blocked = await login();
  expect(blocked.status).toBe(429);
  expect(blocked.body).toEqual({ error: expect.any(String) });
  expect(blocked.headers['set-cookie']).toBeUndefined();

  vi.setSystemTime(new Date('2030-01-01T00:14:59Z'));
  expect((await login()).status).toBe(429);

  vi.setSystemTime(new Date('2030-01-01T00:15:00Z'));
  expect((await login()).status).toBe(200);
});

test('concurrent logins cannot get around the limit', async () => {
  const guesses = await Promise.all(
    Array.from({ length: 12 }, () =>
      login({ ...credentials, password: 'wrong' }),
    ),
  );

  const statuses = guesses.map((response) => response.status);
  expect(statuses.filter((status) => status === 401)).toHaveLength(5);
  expect(statuses.filter((status) => status === 429)).toHaveLength(7);
});

test('a successful login resets the failed attempts', async () => {
  await failLogin(4);
  expect((await login()).status).toBe(200);

  await failLogin(5);
  expect((await login()).status).toBe(429);
});

test('usernames are limited separately, ignoring letter case', async () => {
  await failLogin(3, 'boss');
  await failLogin(2, 'BOSS');
  expect((await login({ ...credentials, username: 'bOSS' })).status).toBe(429);

  await failLogin(1, 'worker');
});

test('an unknown username is limited like an existing one', async () => {
  await failLogin(5);
  await failLogin(5, 'nobody');

  const existing = await login();
  const unknown = await login({ ...credentials, username: 'nobody' });
  expect(unknown.status).toBe(429);
  expect(unknown.body).toEqual(existing.body);
});

test('existing sessions of a blocked user keep working', async () => {
  const cookie = await loginCookie();
  await failLogin(5);
  expect((await login()).status).toBe(429);

  expect((await me(cookie)).status).toBe(200);
});
