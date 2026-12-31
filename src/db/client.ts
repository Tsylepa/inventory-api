import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import SqliteDatabase from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

// Resolves to the project root from both src/db and dist/db.
const migrationsFolder = fileURLToPath(
  new URL('../../drizzle', import.meta.url),
);

/** Opens the database file, creating it if needed, and applies migrations. */
export function openDatabase(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  const db = drizzle({ client: new SqliteDatabase(path) });
  db.$client.pragma('foreign_keys = ON');
  migrate(db, { migrationsFolder });
  return db;
}

export type Database = ReturnType<typeof openDatabase>;
