import request from 'supertest';
import { afterAll, expect, test } from 'vitest';
import { createApp } from './app.js';
import { createTestDatabase } from './test-database.js';

const { db, cleanup } = createTestDatabase();
afterAll(cleanup);

test('an unknown path responds 404 with a JSON error', async () => {
  const response = await request(createApp(db)).get('/unknown');

  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: 'Not found' });
});
