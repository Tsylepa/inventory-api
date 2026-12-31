import request from 'supertest';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createApp } from '../app.js';
import { createTestDatabase } from '../test-database.js';
import {
  administrator,
  cookieFrom,
  loginCookie,
  registerEmployee,
} from '../test-users.js';
import { ensureAdministrator } from '../users/administrator.js';

const apples = { name: 'Яблука', sku: 'AP-1', unit: 'kg' };

let database: ReturnType<typeof createTestDatabase>;
let app: ReturnType<typeof createApp>;
let administratorCookie: string;
let employeeCookie: string;

beforeEach(async () => {
  database = createTestDatabase();
  await ensureAdministrator(database.db, administrator);
  app = createApp(database.db);
  administratorCookie = await loginCookie(app);
  employeeCookie = cookieFrom(await registerEmployee(app, administratorCookie));
});
afterEach(() => database.cleanup());

function createProduct(body: object, cookie = employeeCookie) {
  return request(app).post('/products').set('Cookie', cookie).send(body);
}

function listProducts(cookie = employeeCookie) {
  return request(app).get('/products').set('Cookie', cookie);
}

function updateProduct(
  id: number | string,
  body: object,
  cookie = employeeCookie,
) {
  return request(app).patch(`/products/${id}`).set('Cookie', cookie).send(body);
}

function deleteProduct(id: number | string, cookie = employeeCookie) {
  return request(app).delete(`/products/${id}`).set('Cookie', cookie);
}

async function recordMovement(
  id: number,
  type: 'receipts' | 'issues',
  quantity: number,
) {
  const response = await request(app)
    .post(`/products/${id}/${type}`)
    .set('Cookie', employeeCookie)
    .send({ quantity });
  expect(response.status).toBe(201);
}

test('an employee and the administrator create products and see all of them', async () => {
  const first = await createProduct(apples, employeeCookie);
  const second = await createProduct(
    { name: 'Cable', sku: 'CB-1', unit: 'm' },
    administratorCookie,
  );

  expect(first.status).toBe(201);
  expect(first.body).toEqual({ id: expect.any(Number), ...apples, stock: 0 });
  expect(second.status).toBe(201);
  for (const cookie of [employeeCookie, administratorCookie]) {
    const response = await listProducts(cookie);
    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(2);
    expect(response.body).toEqual(
      expect.arrayContaining([first.body, second.body]),
    );
  }
});

test('the name is trimmed and the SKU is converted to upper case', async () => {
  const response = await createProduct({
    name: '  Яблука ',
    sku: 'ap-1',
    unit: 'kg',
  });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject(apples);
  expect((await listProducts()).body).toEqual([response.body]);
});

test.each([
  ['the shortest name and SKU', { name: 'я', sku: '1' }],
  ['the longest name', { name: 'я'.repeat(200) }],
  ['the longest name surrounded by spaces', { name: ` ${'я'.repeat(200)} ` }],
  ['the longest SKU', { sku: 'A'.repeat(64) }],
  ['every symbol allowed in an SKU', { sku: 'A.Z_0-9/1' }],
  ['the unit pcs', { unit: 'pcs' }],
  ['the unit l', { unit: 'l' }],
  ['the unit m', { unit: 'm' }],
])('a product with %s is created', async (_case, fields) => {
  const response = await createProduct({ ...apples, ...fields });

  expect(response.status).toBe(201);
});

test.each([
  ['no name', 'name', undefined],
  ['a name that is not a string', 'name', 1],
  ['a blank name', 'name', '   '],
  ['a name that is too long', 'name', 'я'.repeat(201)],
  ['no SKU', 'sku', undefined],
  ['an SKU that is not a string', 'sku', 1],
  ['an empty SKU', 'sku', ''],
  ['an SKU that is too long', 'sku', 'A'.repeat(65)],
  ['a space in the SKU', 'sku', 'AP 1'],
  ['a line break after the SKU', 'sku', 'AP-1\n'],
  ['a Cyrillic letter in the SKU', 'sku', 'АP-1'],
  // Its upper case is the Latin "SS".
  ['a non-Latin letter in the SKU', 'sku', 'ß'],
  ['no unit', 'unit', undefined],
  ['an unknown unit', 'unit', 'box'],
  ['a unit in upper case', 'unit', 'KG'],
  ['a unit that is not a string', 'unit', ['kg']],
])(
  'a product with %s responds 400 and is not created',
  async (_case, field, value) => {
    const response = await createProduct({ ...apples, [field]: value });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: expect.stringMatching(new RegExp(`^${field} `)),
    });
    expect((await listProducts()).body).toEqual([]);
  },
);

test.each([
  ['invalid JSON', '{'],
  ['an array', '[]'],
  ['no body', undefined],
])('creating a product with %s responds 400', async (_case, body) => {
  const response = await request(app)
    .post('/products')
    .set('Cookie', employeeCookie)
    .set('Content-Type', 'application/json')
    .send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test.each(['AP-1', 'ap-1'])(
  'creating a product with the taken SKU "%s" responds 409',
  async (sku) => {
    const existing = (await createProduct(apples)).body;

    const response = await createProduct({ name: 'Груші', sku, unit: 'pcs' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect((await listProducts()).body).toEqual([existing]);
  },
);

test('products are listed by name in Ukrainian order and then by SKU', async () => {
  for (const [name, sku] of [
    ['Яблука', 'AP-2'],
    ['Їжа', 'FD-1'],
    ['яблука', 'AP-0'],
    ['Яблука', 'AP-1'],
    ['Ґудзики', 'BT-1'],
    ['Дріт', 'WR-1'],
    ['Гвинти', 'SC-1'],
    ['Ємність', 'CN-1'],
    ['Йод', 'IO-1'],
    ['Іграшки', 'TY-1'],
  ]) {
    const response = await createProduct({ name, sku, unit: 'pcs' });
    expect(response.status).toBe(201);
  }

  const { body } = await listProducts();

  expect(body.map(({ name, sku }: typeof apples) => `${name} ${sku}`)).toEqual([
    'Гвинти SC-1',
    'Ґудзики BT-1',
    'Дріт WR-1',
    'Ємність CN-1',
    'Іграшки TY-1',
    'Їжа FD-1',
    'Йод IO-1',
    'яблука AP-0',
    'Яблука AP-1',
    'Яблука AP-2',
  ]);
});

test.each([
  ['the name', { name: '  Груші ' }, { name: 'Груші' }],
  ['the SKU', { sku: 'pr-1' }, { sku: 'PR-1' }],
  ['the unit', { unit: 'pcs' }, { unit: 'pcs' }],
  [
    'all fields',
    { name: 'Груші', sku: 'PR-1', unit: 'pcs' },
    { name: 'Груші', sku: 'PR-1', unit: 'pcs' },
  ],
])(
  'changing %s of a product keeps its other fields',
  async (_case, changes, expected) => {
    const existing = (await createProduct(apples)).body;

    const response = await updateProduct(existing.id, changes);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...existing, ...expected });
    expect((await listProducts()).body).toEqual([response.body]);
  },
);

test('the administrator changes a product', async () => {
  const { id } = (await createProduct(apples)).body;

  const response = await updateProduct(
    id,
    { name: 'Груші' },
    administratorCookie,
  );

  expect(response.status).toBe(200);
});

test.each([
  ['a blank name', 'name', '   '],
  ['a name that is null', 'name', null],
  ['an SKU that is too long', 'sku', 'A'.repeat(65)],
  ['an SKU that is not a string', 'sku', 1],
  ['an unknown unit', 'unit', 'box'],
  ['a unit that is null', 'unit', null],
])(
  'changing a product to have %s responds 400 and changes nothing',
  async (_case, field, value) => {
    const existing = (await createProduct(apples)).body;

    const response = await updateProduct(existing.id, {
      name: 'Груші',
      sku: 'PR-1',
      [field]: value,
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: expect.stringMatching(new RegExp(`^${field} `)),
    });
    expect((await listProducts()).body).toEqual([existing]);
  },
);

test.each([
  ['an empty object', '{}'],
  ['only unknown fields', '{"stock":5}'],
  ['an array', '[]'],
  ['no body', undefined],
])('changing a product with %s responds 400', async (_case, body) => {
  const existing = (await createProduct(apples)).body;

  const response = await request(app)
    .patch(`/products/${existing.id}`)
    .set('Cookie', employeeCookie)
    .set('Content-Type', 'application/json')
    .send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
  expect((await listProducts()).body).toEqual([existing]);
});

test.each(['PR-1', 'pr-1'])(
  'changing the SKU to "%s", taken by another product, responds 409 and changes nothing',
  async (sku) => {
    const pears = { name: 'Груші', sku: 'PR-1', unit: 'kg' };
    const other = (await createProduct(pears)).body;
    const existing = (await createProduct(apples)).body;

    const response = await updateProduct(existing.id, { name: 'Сливи', sku });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect((await listProducts()).body).toEqual([other, existing]);
  },
);

test.each(['AP-1', 'ap-1'])(
  'a product\'s own SKU can be sent as "%s"',
  async (sku) => {
    const existing = (await createProduct(apples)).body;

    const response = await updateProduct(existing.id, { name: 'Груші', sku });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...existing, name: 'Груші' });
  },
);

test.each(['999', 'abc'])(
  'changing the unknown product "%s" responds 404',
  async (id) => {
    const response = await updateProduct(id, { name: 'Груші' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'No such product' });
  },
);

test('a product cannot be changed without a session', async () => {
  const existing = (await createProduct(apples)).body;

  const response = await updateProduct(existing.id, { name: 'Груші' }, '');

  expect(response.status).toBe(401);
  expect((await listProducts()).body).toEqual([existing]);
});

test('the name and the SKU of a product with movements can change', async () => {
  const { id } = (await createProduct(apples)).body;
  await recordMovement(id, 'receipts', 2.5);

  const response = await updateProduct(id, {
    name: 'Груші',
    sku: 'PR-1',
    unit: 'kg',
  });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    id,
    name: 'Груші',
    sku: 'PR-1',
    unit: 'kg',
    stock: 2.5,
  });
  expect((await listProducts()).body).toEqual([response.body]);
});

test('changing the unit of a product with movements responds 409 and changes nothing', async () => {
  const existing = (await createProduct(apples)).body;
  await recordMovement(existing.id, 'receipts', 2.5);
  await recordMovement(existing.id, 'issues', 2.5);

  const response = await updateProduct(existing.id, {
    name: 'Груші',
    sku: 'PR-1',
    unit: 'pcs',
  });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: expect.any(String) });
  expect((await listProducts()).body).toEqual([existing]);
});

test('an employee and the administrator delete products without movements', async () => {
  const first = (await createProduct(apples)).body;
  const second = (await createProduct({ ...apples, sku: 'AP-2' })).body;
  const kept = (await createProduct({ ...apples, sku: 'AP-3' })).body;

  const responses = [
    await deleteProduct(first.id, employeeCookie),
    await deleteProduct(second.id, administratorCookie),
  ];

  for (const response of responses) {
    expect(response.status).toBe(204);
    expect(response.text).toBe('');
  }
  expect((await listProducts()).body).toEqual([kept]);
});

test('the SKU of a deleted product can be used again', async () => {
  const { id } = (await createProduct(apples)).body;
  await deleteProduct(id);

  const response = await createProduct(apples);

  expect(response.status).toBe(201);
});

test('deleting a product with movements responds 409 and changes nothing', async () => {
  const { id } = (await createProduct(apples)).body;
  await recordMovement(id, 'receipts', 2.5);
  await recordMovement(id, 'issues', 2.5);

  const response = await deleteProduct(id);

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: expect.any(String) });
  expect((await listProducts()).body).toEqual([{ id, ...apples, stock: 0 }]);
  const history = await request(app)
    .get(`/products/${id}/movements`)
    .set('Cookie', employeeCookie);
  expect(history.body).toHaveLength(2);
});

test.each(['999', 'abc'])(
  'deleting the unknown product "%s" responds 404',
  async (id) => {
    const response = await deleteProduct(id);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'No such product' });
  },
);

test('a product cannot be deleted without a session', async () => {
  const existing = (await createProduct(apples)).body;

  expect((await deleteProduct(existing.id, '')).status).toBe(401);
  expect((await listProducts()).body).toEqual([existing]);
});

test('products cannot be created or listed without a session', async () => {
  expect((await createProduct(apples, '')).status).toBe(401);
  expect((await listProducts('')).status).toBe(401);
  expect((await listProducts()).body).toEqual([]);
});
