import { sql } from 'drizzle-orm';
import {
  check,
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
