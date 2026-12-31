import request from 'supertest';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../app.js';
import { invitations, sessions } from '../db/schema.js';
import { createTestDatabase } from '../test-database.js';
import { ensureAdministrator } from '../users/administrator.js';

const administrator = { username: 'boss', password: 'correct horse battery' };

let database: ReturnType<typeof createTestDatabase>;
let app: ReturnType<typeof createApp>;
let administratorCookie: string;

beforeEach(async () => {
  database = createTestDatabase();
  await ensureAdministrator(database.db, administrator);
  app = createApp(database.db);
  administratorCookie = await loginCookie();
});
afterEach(() => {
  vi.useRealTimers();
  database.cleanup();
});

function cookieFrom(response: request.Response) {
  return response.headers['set-cookie'][0].split(';')[0];
}

async function loginCookie() {
  const response = await request(app).post('/login').send(administrator);
  expect(response.status).toBe(200);
  return cookieFrom(response);
}

function invite(cookie = administratorCookie) {
  return request(app).post('/invitations').set('Cookie', cookie);
}

test('the administrator creates an invitation that expires in seven days', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  administratorCookie = await loginCookie();

  const response = await invite();

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: expect.any(Number),
    // 256 bits in base64url.
    code: expect.stringMatching(/^[\w-]{43}$/),
    expiresAt: '2030-01-08T00:00:00.000Z',
  });
  expect((await invite()).body.code).not.toBe(response.body.code);
});

test('creating an invitation without a session responds 401', async () => {
  expect((await invite('')).status).toBe(401);
});

test('with a registration page the invitation has a link with the code', async () => {
  app = createApp(database.db, {
    registrationPageUrl: 'https://shop.example/register?lang=uk',
  });

  const { body } = await invite();

  expect(body.link).toBe(
    `https://shop.example/register?lang=uk#code=${body.code}`,
  );
});

const password = 'a long enough password';

function register(body: object) {
  return request(app).post('/register').send(body);
}

async function invitationCode(): Promise<string> {
  const response = await invite();
  expect(response.status).toBe(201);
  return response.body.code;
}

test('a new employee registers with the code and is logged in', async () => {
  const response = await register({
    code: await invitationCode(),
    username: 'Worker',
    password,
  });

  const employee = {
    id: expect.any(Number),
    username: 'worker',
    role: 'employee',
  };
  expect(response.status).toBe(201);
  expect(response.body).toEqual(employee);

  const current = await request(app)
    .get('/me')
    .set('Cookie', cookieFrom(response));
  expect(current.status).toBe(200);
  expect(current.body).toEqual(employee);

  const loggedIn = await request(app)
    .post('/login')
    .send({ username: 'worker', password });
  expect(loggedIn.status).toBe(200);
});

test('an employee cannot create invitations', async () => {
  const employee = await register({
    code: await invitationCode(),
    username: 'worker',
    password,
  });

  const response = await invite(cookieFrom(employee));

  expect(response.status).toBe(403);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test.each([
  ['invalid JSON', () => '{'],
  ['no body', () => undefined],
  ['no code', () => ({ username: 'worker', password })],
  [
    'a code that is not a string',
    () => ({ code: 1, username: 'worker', password }),
  ],
  ['no username', (code: string) => ({ code, password })],
  ['no password', (code: string) => ({ code, username: 'worker' })],
  [
    'a bad username',
    (code: string) => ({ code, username: 'my worker', password }),
  ],
  [
    'a short password',
    (code: string) => ({ code, username: 'worker', password: 'short' }),
  ],
])(
  'a registration with %s responds 400 and keeps the invitation',
  async (_case, bodyWith) => {
    const code = await invitationCode();

    const response = await request(app)
      .post('/register')
      .set('Content-Type', 'application/json')
      .send(bodyWith(code));

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
    const retry = await register({ code, username: 'worker', password });
    expect(retry.status).toBe(201);
  },
);

test('unknown, used and expired codes give the same 403', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  administratorCookie = await loginCookie();
  const used = await invitationCode();
  const expired = await invitationCode();
  const first = await register({ code: used, username: 'first', password });
  expect(first.status).toBe(201);

  vi.setSystemTime(new Date('2030-01-08T00:00:00Z'));
  for (const code of ['unknown', used, expired]) {
    const response = await register({ code, username: 'worker', password });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Invalid invitation code' });
    expect(response.headers['set-cookie']).toBeUndefined();
  }
});

test('an invitation works until the end of the seven days', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  administratorCookie = await loginCookie();
  const code = await invitationCode();

  vi.setSystemTime(new Date('2030-01-07T23:59:59Z'));
  const response = await register({ code, username: 'worker', password });

  expect(response.status).toBe(201);
});

test('without a valid code a taken username is not revealed', async () => {
  const response = await register({
    code: 'unknown',
    username: administrator.username,
    password,
  });

  expect(response.status).toBe(403);
});

test('a taken username responds 409 and keeps the invitation', async () => {
  const code = await invitationCode();

  const taken = await register({ code, username: 'BOSS', password });
  expect(taken.status).toBe(409);
  expect(taken.body).toEqual({ error: expect.any(String) });
  expect(taken.headers['set-cookie']).toBeUndefined();

  const retry = await register({ code, username: 'worker', password });
  expect(retry.status).toBe(201);
});

test('concurrent registrations use an invitation only once', async () => {
  const code = await invitationCode();

  const responses = await Promise.all(
    ['anna', 'boris', 'clara', 'denys'].map((username) =>
      register({ code, username, password }),
    ),
  );

  const statuses = responses.map((response) => response.status).sort();
  expect(statuses).toEqual([201, 403, 403, 403]);
});

test('concurrent registrations of one username keep the unused invitation', async () => {
  const codes = [await invitationCode(), await invitationCode()];

  const responses = await Promise.all(
    codes.map((code) => register({ code, username: 'worker', password })),
  );

  const statuses = responses.map((response) => response.status);
  expect([...statuses].sort()).toEqual([201, 409]);
  const code = codes[statuses.indexOf(409)];
  const retry = await register({ code, username: 'other', password });
  expect(retry.status).toBe(201);
});

test('the code stored in the database does not work as a code', async () => {
  await invitationCode();
  const [stored] = database.db.select().from(invitations).all();

  const response = await register({
    code: stored.codeHash,
    username: 'worker',
    password,
  });

  expect(response.status).toBe(403);
});

test('registration works with an invalid cookie', async () => {
  const response = await register({
    code: await invitationCode(),
    username: 'worker',
    password,
  }).set('Cookie', 'session=forged');

  expect(response.status).toBe(201);
});

// Removal of expired sessions is not visible through the API, so this test
// looks at the table.
test('registration removes expired sessions and the one of the same browser', async () => {
  const code = await invitationCode();
  const otherDevice = await loginCookie();
  database.db
    .insert(sessions)
    .values({ tokenHash: 'expired', userId: 1, expiresAt: new Date(0) })
    .run();

  const response = await register({ code, username: 'worker', password }).set(
    'Cookie',
    administratorCookie,
  );

  expect(response.status).toBe(201);
  const me = (cookie: string) => request(app).get('/me').set('Cookie', cookie);
  expect((await me(administratorCookie)).status).toBe(401);
  expect((await me(otherDevice)).status).toBe(200);
  const remaining = database.db.select().from(sessions).all();
  expect(remaining).toHaveLength(2);
  expect(remaining.map((session) => session.tokenHash)).not.toContain(
    'expired',
  );
});

function listInvitations(cookie = administratorCookie) {
  return request(app).get('/invitations').set('Cookie', cookie);
}

test('the administrator lists only pending invitations, without codes', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  administratorCookie = await loginCookie();
  await invite(); // Expires before the list is requested.
  vi.setSystemTime(new Date('2030-01-02T00:00:00Z'));
  administratorCookie = await loginCookie();
  const used = await invitationCode();
  const first = (await invite()).body;
  const second = (await invite()).body;
  const employee = await register({ code: used, username: 'worker', password });
  expect(employee.status).toBe(201);

  vi.setSystemTime(new Date('2030-01-08T00:00:00Z'));
  const response = await listInvitations();

  expect(response.status).toBe(200);
  expect(response.body).toEqual([
    { id: first.id, expiresAt: '2030-01-09T00:00:00.000Z' },
    { id: second.id, expiresAt: '2030-01-09T00:00:00.000Z' },
  ]);
});

function revoke(id: number | string, cookie = administratorCookie) {
  return request(app).delete(`/invitations/${id}`).set('Cookie', cookie);
}

test('a revoked invitation is not listed and its code does not work', async () => {
  const revoked = (await invite()).body;
  const kept = (await invite()).body;

  const response = await revoke(revoked.id);

  expect(response.status).toBe(204);
  expect((await listInvitations()).body).toEqual([
    { id: kept.id, expiresAt: kept.expiresAt },
  ]);
  const refused = await register({
    code: revoked.code,
    username: 'worker',
    password,
  });
  expect(refused.status).toBe(403);
  expect(refused.body).toEqual({ error: 'Invalid invitation code' });
  const accepted = await register({
    code: kept.code,
    username: 'worker',
    password,
  });
  expect(accepted.status).toBe(201);
});

test('revoking an invitation that is not pending responds 404', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  administratorCookie = await loginCookie();
  const expired = (await invite()).body;
  const used = (await invite()).body;
  const revoked = (await invite()).body;
  const employee = await register({
    code: used.code,
    username: 'worker',
    password,
  });
  expect(employee.status).toBe(201);
  expect((await revoke(revoked.id)).status).toBe(204);

  // Checked before the expiry date, so that only their own state matters.
  for (const id of [used.id, revoked.id, 999, 'unknown']) {
    const response = await revoke(id);
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: expect.any(String) });
  }

  vi.setSystemTime(new Date('2030-01-08T00:00:00Z'));
  administratorCookie = await loginCookie();
  expect((await revoke(expired.id)).status).toBe(404);
});

test('only the administrator can list and revoke invitations', async () => {
  const pending = (await invite()).body;
  const employee = cookieFrom(
    await register({
      code: await invitationCode(),
      username: 'worker',
      password,
    }),
  );

  expect((await listInvitations(employee)).status).toBe(403);
  expect((await revoke(pending.id, employee)).status).toBe(403);
  expect((await listInvitations('')).status).toBe(401);
  expect((await revoke(pending.id, '')).status).toBe(401);
  expect((await listInvitations()).body).toHaveLength(1);
});
