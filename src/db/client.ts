import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import SqliteDatabase from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';

export function openDatabase(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  return drizzle({ client: new SqliteDatabase(path) });
}

export type Database = ReturnType<typeof openDatabase>;
