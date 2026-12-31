import request from 'supertest';
import { afterAll, expect, test } from 'vitest';
import { createApp } from './app.js';
import { createTestDatabase } from './test-database.js';

const { db, cleanup } = createTestDatabase();
afterAll(cleanup);

test('an unknown path responds 401 with a JSON error when not logged in', async () => {
  const response = await request(createApp(db)).get('/unknown');

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: 'Authentication required' });
});
