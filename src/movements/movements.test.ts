import request from 'supertest';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../app.js';
import { createTestDatabase } from '../test-database.js';
import {
  administrator,
  cookieFrom,
  employee,
  loginCookie,
  registerEmployee,
} from '../test-users.js';
import { ensureAdministrator } from '../users/administrator.js';

let database: ReturnType<typeof createTestDatabase>;
let app: ReturnType<typeof createApp>;
let administratorCookie: string;
let employeeCookie: string;
let employeeId: number;
let apples: number;

beforeEach(async () => {
  database = createTestDatabase();
  await ensureAdministrator(database.db, administrator);
  app = createApp(database.db);
  administratorCookie = await loginCookie(app);
  const registered = await registerEmployee(app, administratorCookie);
  employeeId = registered.body.id;
  employeeCookie = cookieFrom(registered);
  apples = await createProduct({ name: 'Яблука', sku: 'AP-1', unit: 'kg' });
});
afterEach(() => {
  vi.useRealTimers();
  database.cleanup();
});

/** Creates a product and returns its id. */
async function createProduct(product: object): Promise<number> {
  const response = await request(app)
    .post('/products')
    .set('Cookie', employeeCookie)
    .send(product);
  expect(response.status).toBe(201);
  return response.body.id;
}

/** Returns the stock of every product by its SKU. */
async function listStock() {
  const response = await request(app)
    .get('/products')
    .set('Cookie', employeeCookie);
  expect(response.status).toBe(200);
  return Object.fromEntries(
    response.body.map(({ sku, stock }: { sku: string; stock: number }) => [
      sku,
      stock,
    ]),
  );
}

function recordReceipt(
  productId: number | string,
  body: object,
  cookie = employeeCookie,
) {
  return request(app)
    .post(`/products/${productId}/receipts`)
    .set('Cookie', cookie)
    .send(body);
}

function recordIssue(
  productId: number | string,
  body: object,
  cookie = employeeCookie,
) {
  return request(app)
    .post(`/products/${productId}/issues`)
    .set('Cookie', cookie)
    .send(body);
}

function listMovements(productId: number | string, cookie = employeeCookie) {
  return request(app)
    .get(`/products/${productId}/movements`)
    .set('Cookie', cookie);
}

test('a receipt is recorded with its author and time and adds to the stock', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  employeeCookie = await loginCookie(app, employee);

  const response = await recordReceipt(apples, {
    quantity: 1.25,
    note: 'First delivery',
  });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    movement: {
      id: expect.any(Number),
      type: 'receipt',
      quantity: 1.25,
      note: 'First delivery',
      recordedAt: '2030-01-01T00:00:00.000Z',
      recordedBy: { id: employeeId, username: 'worker' },
    },
    stock: 1.25,
  });
  expect(await listStock()).toEqual({ 'AP-1': 1.25 });
});

test('stock is the exact sum of the receipts of each product', async () => {
  const cable = await createProduct({ name: 'Дріт', sku: 'WR-1', unit: 'm' });
  await createProduct({ name: 'Гвинти', sku: 'SC-1', unit: 'pcs' });

  expect((await recordReceipt(apples, { quantity: 0.1 })).body.stock).toBe(0.1);
  expect((await recordReceipt(cable, { quantity: 7 })).body.stock).toBe(7);
  expect((await recordReceipt(apples, { quantity: 0.2 })).body.stock).toBe(0.3);

  expect(await listStock()).toEqual({ 'AP-1': 0.3, 'WR-1': 7, 'SC-1': 0 });
});

test('the request cannot set the author, the time or the type', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  employeeCookie = await loginCookie(app, employee);

  const response = await recordReceipt(apples, {
    quantity: 1,
    id: 999,
    type: 'issue',
    recordedAt: '2020-01-01T00:00:00.000Z',
    recordedBy: { id: 1, username: 'boss' },
  });

  expect(response.status).toBe(201);
  expect(response.body.movement).toMatchObject({
    type: 'receipt',
    recordedAt: '2030-01-01T00:00:00.000Z',
    recordedBy: { id: employeeId, username: 'worker' },
  });
  expect(response.body.movement.id).not.toBe(999);
});

test.each([0.001, 1.005, 4.35, 999_999.999, 1_000_000])(
  'a receipt of %d is recorded exactly',
  async (quantity) => {
    const response = await recordReceipt(apples, { quantity });

    expect(response.status).toBe(201);
    expect(response.body.movement.quantity).toBe(quantity);
    expect(response.body.stock).toBe(quantity);
  },
);

test.each([
  ['no quantity', { quantity: undefined }, 'quantity'],
  ['a quantity that is text', { quantity: '1' }, 'quantity'],
  ['a zero quantity', { quantity: 0 }, 'quantity'],
  ['a negative quantity', { quantity: -1 }, 'quantity'],
  ['a quantity that is too large', { quantity: 1_000_000.001 }, 'quantity'],
  ['four decimal places', { quantity: 1.2345 }, 'quantity'],
  ['a quantity that would round to zero', { quantity: 0.0001 }, 'quantity'],
  ['a note that is not text', { note: 1 }, 'note'],
  ['a note that is null', { note: null }, 'note'],
  ['a note that is too long', { note: 'я'.repeat(501) }, 'note'],
])(
  'a receipt with %s responds 400 and is not recorded',
  async (_case, fields, field) => {
    const response = await recordReceipt(apples, { quantity: 1, ...fields });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: expect.stringMatching(new RegExp(`^${field} `)),
    });
    expect(await listStock()).toEqual({ 'AP-1': 0 });
  },
);

test('a receipt without a body responds 400', async () => {
  const response = await request(app)
    .post(`/products/${apples}/receipts`)
    .set('Cookie', employeeCookie);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test('a product measured in pieces takes only whole quantities', async () => {
  const screws = await createProduct({
    name: 'Гвинти',
    sku: 'SC-1',
    unit: 'pcs',
  });

  const fractional = await recordReceipt(screws, { quantity: 1.5 });
  expect(fractional.status).toBe(400);
  expect(fractional.body).toEqual({
    error: expect.stringMatching(/^quantity /),
  });
  expect(await listStock()).toEqual({ 'AP-1': 0, 'SC-1': 0 });

  const whole = await recordReceipt(screws, { quantity: 2 });
  expect(whole.status).toBe(201);
  expect(whole.body.stock).toBe(2);
});

test.each([
  ['missing', undefined, null],
  ['empty', '', null],
  ['blank', '   ', null],
  ['surrounded by spaces', '  First delivery ', 'First delivery'],
  ['as long as allowed', ` ${'я'.repeat(500)} `, 'я'.repeat(500)],
])('a note that is %s is accepted', async (_case, note, expected) => {
  const response = await recordReceipt(apples, { quantity: 1, note });

  expect(response.status).toBe(201);
  expect(response.body.movement.note).toBe(expected);
});

test('a receipt of an unknown product responds 404', async () => {
  for (const id of [999, 'unknown']) {
    const response = await recordReceipt(id, { quantity: 1 });
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: expect.any(String) });
  }
});

test('the administrator can record a receipt, but nobody without a session', async () => {
  const response = await recordReceipt(
    apples,
    { quantity: 1 },
    administratorCookie,
  );
  expect(response.status).toBe(201);
  expect(response.body.movement.recordedBy.username).toBe('boss');

  expect((await recordReceipt(apples, { quantity: 1 }, '')).status).toBe(401);
  expect(await listStock()).toEqual({ 'AP-1': 1 });
});

test('an issue is recorded with its author and time and takes from the stock', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  employeeCookie = await loginCookie(app, employee);
  await recordReceipt(apples, { quantity: 10 });

  const response = await recordIssue(apples, { quantity: 4.5, note: ' Sold ' });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    movement: {
      id: expect.any(Number),
      type: 'issue',
      quantity: 4.5,
      note: 'Sold',
      recordedAt: '2030-01-01T00:00:00.000Z',
      recordedBy: { id: employeeId, username: 'worker' },
    },
    stock: 5.5,
  });
  expect(await listStock()).toEqual({ 'AP-1': 5.5 });
});

test('an issue that exceeds the stock responds 409 with the stock and is not recorded', async () => {
  const unstocked = await recordIssue(apples, { quantity: 1 });
  expect(unstocked.status).toBe(409);
  expect(unstocked.body).toEqual({ error: expect.any(String), stock: 0 });

  await recordReceipt(apples, { quantity: 6 });
  const response = await recordIssue(apples, { quantity: 6.001 });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: expect.any(String), stock: 6 });
  expect(await listStock()).toEqual({ 'AP-1': 6 });
});

test('issuing exactly all of the stock leaves zero', async () => {
  await recordReceipt(apples, { quantity: 0.1 });
  await recordReceipt(apples, { quantity: 0.2 });

  const response = await recordIssue(apples, { quantity: 0.3 });

  expect(response.status).toBe(201);
  expect(response.body.stock).toBe(0);
  expect(await listStock()).toEqual({ 'AP-1': 0 });
});

test('only the stock of the issued product counts', async () => {
  const cable = await createProduct({ name: 'Дріт', sku: 'WR-1', unit: 'm' });
  await recordReceipt(cable, { quantity: 5 });

  const response = await recordIssue(apples, { quantity: 1 });

  expect(response.status).toBe(409);
  expect(response.body.stock).toBe(0);
  expect(await listStock()).toEqual({ 'AP-1': 0, 'WR-1': 5 });
});

test('simultaneous issues never take more than the stock', async () => {
  await recordReceipt(apples, { quantity: 10 });

  const responses = await Promise.all(
    Array.from({ length: 5 }, () => recordIssue(apples, { quantity: 4 })),
  );

  expect(responses.map(({ status }) => status).sort()).toEqual([
    201, 201, 409, 409, 409,
  ]);
  expect(await listStock()).toEqual({ 'AP-1': 2 });
});

test.each([
  ['no quantity', { quantity: undefined }, 'quantity'],
  ['a negative quantity', { quantity: -1 }, 'quantity'],
  ['four decimal places', { quantity: 1.2345 }, 'quantity'],
  ['a note that is too long', { note: 'я'.repeat(501) }, 'note'],
])(
  'an issue with %s responds 400 and is not recorded',
  async (_case, fields, field) => {
    await recordReceipt(apples, { quantity: 10 });

    const response = await recordIssue(apples, { quantity: 1, ...fields });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: expect.stringMatching(new RegExp(`^${field} `)),
    });
    expect(await listStock()).toEqual({ 'AP-1': 10 });
  },
);

test('a product measured in pieces is issued only in whole quantities', async () => {
  const screws = await createProduct({
    name: 'Гвинти',
    sku: 'SC-1',
    unit: 'pcs',
  });
  await recordReceipt(screws, { quantity: 2 });

  const response = await recordIssue(screws, { quantity: 1.5 });

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.stringMatching(/^quantity /) });
  expect(await listStock()).toEqual({ 'AP-1': 0, 'SC-1': 2 });
});

test('an issue of an unknown product responds 404', async () => {
  for (const id of [999, 'unknown']) {
    const response = await recordIssue(id, { quantity: 1 });
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: expect.any(String) });
  }
});

test('the administrator can record an issue, but nobody without a session', async () => {
  await recordReceipt(apples, { quantity: 3 });

  const response = await recordIssue(
    apples,
    { quantity: 1 },
    administratorCookie,
  );
  expect(response.status).toBe(201);
  expect(response.body.movement.recordedBy.username).toBe('boss');

  expect((await recordIssue(apples, { quantity: 1 }, '')).status).toBe(401);
  expect(await listStock()).toEqual({ 'AP-1': 2 });
});

test('the history has all movements of the product, from the most recently recorded', async () => {
  // The clock stands still, so all movements have the same time.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T00:00:00Z') });
  employeeCookie = await loginCookie(app, employee);
  administratorCookie = await loginCookie(app);
  const cable = await createProduct({ name: 'Дріт', sku: 'WR-1', unit: 'm' });

  const first = await recordReceipt(apples, { quantity: 1.25, note: 'First' });
  await recordReceipt(cable, { quantity: 7 });
  const second = await recordIssue(apples, { quantity: 0.5 });
  const third = await recordReceipt(
    apples,
    { quantity: 3 },
    administratorCookie,
  );

  const response = await listMovements(apples);

  expect(response.status).toBe(200);
  expect(response.body).toEqual([
    third.body.movement,
    second.body.movement,
    first.body.movement,
  ]);
  expect(response.body[2]).toEqual({
    id: expect.any(Number),
    type: 'receipt',
    quantity: 1.25,
    note: 'First',
    recordedAt: '2030-01-01T00:00:00.000Z',
    recordedBy: { id: employeeId, username: 'worker' },
  });
});

test('the history of a product without movements is empty, and of an unknown product responds 404', async () => {
  const empty = await listMovements(apples);
  expect(empty.status).toBe(200);
  expect(empty.body).toEqual([]);

  for (const id of [999, 'unknown']) {
    const response = await listMovements(id);
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: expect.any(String) });
  }
});

test('the history still shows the author of a movement after they are disabled', async () => {
  await recordReceipt(apples, { quantity: 1 });
  const disabled = await request(app)
    .post(`/users/${employeeId}/disable`)
    .set('Cookie', administratorCookie);
  expect(disabled.status).toBe(204);

  const response = await listMovements(apples, administratorCookie);

  expect(response.status).toBe(200);
  expect(response.body).toHaveLength(1);
  expect(response.body[0].recordedBy).toEqual({
    id: employeeId,
    username: 'worker',
  });
});

test('the history is closed to anyone without a session', async () => {
  const response = await listMovements(apples, '');

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: expect.any(String) });
});
