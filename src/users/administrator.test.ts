import request from 'supertest';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createApp } from '../app.js';
import { createTestDatabase } from '../test-database.js';
import { ensureAdministrator } from './administrator.js';

const password = 'correct horse battery';

let database: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  database = createTestDatabase();
});
afterEach(() => database.cleanup());

async function loginStatus(username: string, password: string) {
  const response = await request(createApp(database.db))
    .post('/login')
    .send({ username, password });
  return response.status;
}

test.each([
  ['username is missing', { password }],
  ['password is missing', { username: 'boss' }],
  ['username is empty', { username: '', password }],
])('without an administrator it fails if the %s', async (_case, options) => {
  await expect(ensureAdministrator(database.db, options)).rejects.toThrow(
    'ADMIN_USERNAME and ADMIN_PASSWORD',
  );
});

test.each(['ab', 'a'.repeat(33), 'my boss', 'бос'])(
  'it rejects the username "%s"',
  async (username) => {
    await expect(
      ensureAdministrator(database.db, { username, password }),
    ).rejects.toThrow('ADMIN_USERNAME');
  },
);

test.each(['a'.repeat(11), 'a'.repeat(129)])(
  'it rejects the password "%s" without revealing it',
  async (password) => {
    const result = ensureAdministrator(database.db, {
      username: 'boss',
      password,
    });

    await expect(result).rejects.toThrow('ADMIN_PASSWORD');
    await expect(result).rejects.not.toThrow(password);
  },
);

test.each([
  ['a.b', 'a'.repeat(12)],
  ['Z_9-'.repeat(8), 'я'.repeat(128)],
])(
  'it accepts credentials at the length limits',
  async (username, password) => {
    await ensureAdministrator(database.db, { username, password });

    expect(await loginStatus(username, password)).toBe(200);
  },
);

test('once there is an administrator, credentials are ignored', async () => {
  await ensureAdministrator(database.db, { username: 'boss', password });

  await ensureAdministrator(database.db, {});
  await ensureAdministrator(database.db, {
    username: 'other',
    password: 'another long password',
  });

  expect(await loginStatus('boss', password)).toBe(200);
  expect(await loginStatus('other', 'another long password')).toBe(401);
});
