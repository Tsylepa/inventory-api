import request from 'supertest';
import { afterAll, afterEach, expect, test, vi } from 'vitest';
import { createApp } from '../app.js';
import { createTestDatabase } from '../test-database.js';

const { db, cleanup } = createTestDatabase();
afterAll(cleanup);
afterEach(() => vi.restoreAllMocks());

test('GET /health responds 200 when the database is available', async () => {
  const response = await request(createApp(db)).get('/health');

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: 'ok' });
});

test('GET /health responds 503 when the database is unavailable', async () => {
  const unavailable = createTestDatabase();
  unavailable.cleanup();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});

  const response = await request(createApp(unavailable.db)).get('/health');

  expect(response.status).toBe(503);
  expect(response.body).toEqual({ status: 'error' });
  expect(log).toHaveBeenCalled();
});
