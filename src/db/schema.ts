import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

export const users = sqliteTable(
  'users',
  {
    id: integer().primaryKey({ autoIncrement: true }),
    username: text().notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: text({ enum: ['administrator', 'employee'] }).notNull(),
    disabled: integer({ mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    check(
      'users_role_check',
      sql`${table.role} IN ('administrator', 'employee')`,
    ),
    uniqueIndex('users_single_administrator')
      .on(table.role)
      .where(sql`${table.role} = 'administrator'`),
  ],
);

export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
});

export const invitations = sqliteTable('invitations', {
  id: integer().primaryKey({ autoIncrement: true }),
  codeHash: text('code_hash').notNull().unique(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  used: integer({ mode: 'boolean' }).notNull().default(false),
});

export const products = sqliteTable(
  'products',
  {
    id: integer().primaryKey({ autoIncrement: true }),
    name: text().notNull(),
    sku: text().notNull().unique(),
    unit: text({ enum: ['pcs', 'kg', 'l', 'm'] }).notNull(),
  },
  (table) => [
    check('products_unit_check', sql`${table.unit} IN ('pcs', 'kg', 'l', 'm')`),
  ],
);

const toThousandths = (value: number) => Math.round(value * 1000);
const fromThousandths = (thousandths: number) => thousandths / 1000;

/** Whether a quantity can be stored without being rounded. */
export function isStoredExactly(value: number) {
  return fromThousandths(toThousandths(value)) === value;
}

/**
 * A quantity of a product. It is stored as whole thousandths of the unit, so
 * that sums are exact, and read and written as an ordinary number.
 */
const quantity = customType<{ data: number; driverData: number }>({
  dataType: () => 'integer',
  toDriver: toThousandths,
  fromDriver: fromThousandths,
});

export const movements = sqliteTable(
  'movements',
  {
    id: integer().primaryKey({ autoIncrement: true }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id),
    type: text({ enum: ['receipt', 'issue'] }).notNull(),
    quantity: quantity('quantity_thousandths').notNull(),
    note: text(),
    recordedAt: integer('recorded_at', { mode: 'timestamp_ms' }).notNull(),
    recordedBy: integer('recorded_by')
      .notNull()
      .references(() => users.id),
  },
  (table) => [
    index('movements_product_id_index').on(table.productId),
    check('movements_type_check', sql`${table.type} IN ('receipt', 'issue')`),
    check('movements_quantity_check', sql`${table.quantity} > 0`),
  ],
);
