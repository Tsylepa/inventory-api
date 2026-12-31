import request from 'supertest';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createApp } from '../app.js';
import { createTestDatabase } from '../test-database.js';
import { ensureAdministrator } from './administrator.js';
import { resetPassword } from './password-reset.js';

const administrator = { username: 'boss', password: 'correct horse battery' };
const employee = { username: 'worker', password: 'a long enough password' };
const newPassword = 'a brand new password';

let database: ReturnType<typeof createTestDatabase>;
let app: ReturnType<typeof createApp>;
let administratorCookie: string;
let employeeCookie: string;

beforeEach(async () => {
  database = createTestDatabase();
  await ensureAdministrator(database.db, administrator);
  app = createApp(database.db);
  administratorCookie = cookieFrom(await login(administrator));

  const invitation = await request(app)
    .post('/invitations')
    .set('Cookie', administratorCookie);
  const registered = await request(app)
    .post('/register')
    .send({ ...employee, code: invitation.body.code });
  expect(registered.status).toBe(201);
  employeeCookie = cookieFrom(registered);
});
afterEach(() => database.cleanup());

function login(body: object) {
  return request(app).post('/login').send(body);
}

/** Returns an empty string if the response sets no cookie. */
function cookieFrom(response: request.Response): string {
  return response.headers['set-cookie']?.[0].split(';')[0] ?? '';
}

async function meStatus(cookie: string) {
  return (await request(app).get('/me').set('Cookie', cookie)).status;
}

test('a reset replaces the password and ends only that user’s sessions', async () => {
  const otherDevice = cookieFrom(await login(employee));

  await resetPassword(database.db, 'WORKER', newPassword);

  expect(await meStatus(employeeCookie)).toBe(401);
  expect(await meStatus(otherDevice)).toBe(401);
  expect(await meStatus(administratorCookie)).toBe(200);
  expect((await login(employee)).status).toBe(401);
  expect((await login({ ...employee, password: newPassword })).status).toBe(
    200,
  );
});

test('the administrator’s password can be reset', async () => {
  await resetPassword(database.db, 'boss', newPassword);

  expect(await meStatus(administratorCookie)).toBe(401);
  expect((await login(administrator)).status).toBe(401);
  expect(
    (await login({ ...administrator, password: newPassword })).status,
  ).toBe(200);
});

test.each([
  ['the password is too short', 'worker', 'a'.repeat(11), '12-128 characters'],
  ['the password is too long', 'worker', 'a'.repeat(129), '12-128 characters'],
  ['the username is unknown', 'nobody', newPassword, 'no user "nobody"'],
])(
  'if %s, the reset fails and changes nothing',
  async (_case, username, password, message) => {
    await expect(
      resetPassword(database.db, username, password),
    ).rejects.toThrow(message);

    expect(await meStatus(employeeCookie)).toBe(200);
    expect(await meStatus(administratorCookie)).toBe(200);
    expect((await login(employee)).status).toBe(200);
    expect((await login({ ...employee, password })).status).toBe(401);
  },
);

test('a login with the old password during a reset leaves no session', async () => {
  // The reset finishes hashing while these logins still check the password.
  const reset = resetPassword(database.db, 'worker', newPassword);
  const logins = await Promise.all(
    Array.from({ length: 8 }, () => login(employee)),
  );
  await reset;

  for (const loggedIn of logins) {
    expect(await meStatus(cookieFrom(loggedIn))).toBe(401);
  }
});
