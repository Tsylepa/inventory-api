import request from 'supertest';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createApp } from '../app.js';
import { createTestDatabase } from '../test-database.js';
import { ensureAdministrator } from './administrator.js';

const administrator = { username: 'boss', password: 'correct horse battery' };
const employee = { username: 'worker', password: 'a long enough password' };

let database: ReturnType<typeof createTestDatabase>;
let app: ReturnType<typeof createApp>;
let administratorId: number;
let administratorCookie: string;
let employeeId: number;
let employeeCookie: string;

beforeEach(async () => {
  database = createTestDatabase();
  await ensureAdministrator(database.db, administrator);
  app = createApp(database.db);

  const loggedIn = await login(administrator);
  administratorId = loggedIn.body.id;
  administratorCookie = cookieFrom(loggedIn);

  const invitation = await request(app)
    .post('/invitations')
    .set('Cookie', administratorCookie);
  const registered = await request(app)
    .post('/register')
    .send({ ...employee, code: invitation.body.code });
  expect(registered.status).toBe(201);
  employeeId = registered.body.id;
  employeeCookie = cookieFrom(registered);
});
afterEach(() => {
  database.cleanup();
});

function login(body: object) {
  return request(app).post('/login').send(body);
}

function cookieFrom(response: request.Response) {
  return response.headers['set-cookie'][0].split(';')[0];
}

function listUsers(cookie = administratorCookie) {
  return request(app).get('/users').set('Cookie', cookie);
}

test('the administrator lists all users without password hashes', async () => {
  const response = await listUsers();

  expect(response.status).toBe(200);
  expect(response.body).toEqual([
    {
      id: administratorId,
      username: 'boss',
      role: 'administrator',
      disabled: false,
    },
    { id: employeeId, username: 'worker', role: 'employee', disabled: false },
  ]);
});

function me(cookie: string) {
  return request(app).get('/me').set('Cookie', cookie);
}

function disable(id: number | string, cookie = administratorCookie) {
  return request(app).post(`/users/${id}/disable`).set('Cookie', cookie);
}

test('disabling an employee ends their sessions on every device', async () => {
  const otherDevice = cookieFrom(await login(employee));

  const response = await disable(employeeId);

  expect(response.status).toBe(204);
  expect((await me(employeeCookie)).status).toBe(401);
  expect((await me(otherDevice)).status).toBe(401);
  expect((await me(administratorCookie)).status).toBe(200);
  expect((await listUsers()).body).toEqual([
    expect.objectContaining({ id: administratorId, disabled: false }),
    expect.objectContaining({ id: employeeId, disabled: true }),
  ]);
});

test('a disabled user gets the same 401 as for a wrong password', async () => {
  const wrongPassword = await login({ ...employee, password: 'wrong' });
  await disable(employeeId);

  const response = await login(employee);

  expect(response.status).toBe(401);
  expect(response.body).toEqual(wrongPassword.body);
  expect(response.headers['set-cookie']).toBeUndefined();
});

test('disabling a user during their login leaves them without a session', async () => {
  // The password check takes much longer than disabling.
  const [loggedIn, disabled] = await Promise.all([
    login(employee),
    disable(employeeId),
  ]);

  expect(disabled.status).toBe(204);
  const cookie = loggedIn.headers['set-cookie']?.[0].split(';')[0] ?? '';
  expect((await me(cookie)).status).toBe(401);
});

test('logins of a disabled user are limited like failed ones', async () => {
  await disable(employeeId);
  for (let attempt = 0; attempt < 5; attempt++) {
    expect((await login(employee)).status).toBe(401);
  }

  expect((await login(employee)).status).toBe(429);
});

function enable(id: number | string, cookie = administratorCookie) {
  return request(app).post(`/users/${id}/enable`).set('Cookie', cookie);
}

test('an enabled employee logs in again, but old sessions are not restored', async () => {
  await disable(employeeId);

  const response = await enable(employeeId);

  expect(response.status).toBe(204);
  expect((await me(employeeCookie)).status).toBe(401);
  const loggedIn = await login(employee);
  expect(loggedIn.status).toBe(200);
  expect((await me(cookieFrom(loggedIn))).status).toBe(200);
});

test('the administrator cannot be disabled', async () => {
  const response = await disable(administratorId);

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: expect.any(String) });
  expect((await me(administratorCookie)).status).toBe(200);
  expect((await login(administrator)).status).toBe(200);
});

test('disabling or enabling an unknown user responds 404', async () => {
  for (const id of [999, 'unknown']) {
    for (const response of [await disable(id), await enable(id)]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: expect.any(String) });
    }
  }
});

test('repeating disable or enable changes nothing', async () => {
  expect((await enable(employeeId)).status).toBe(204);
  expect((await me(employeeCookie)).status).toBe(200);

  await disable(employeeId);
  const disabled = (await listUsers()).body;
  expect((await disable(employeeId)).status).toBe(204);
  expect((await listUsers()).body).toEqual(disabled);
  expect((await login(employee)).status).toBe(401);
});

test('only the administrator can list, disable and enable users', async () => {
  for (const [cookie, status] of [
    [employeeCookie, 403],
    ['', 401],
  ] as const) {
    expect((await listUsers(cookie)).status).toBe(status);
    expect((await disable(employeeId, cookie)).status).toBe(status);
    expect((await enable(employeeId, cookie)).status).toBe(status);
  }
  expect((await me(employeeCookie)).status).toBe(200);
});
