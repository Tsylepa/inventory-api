import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from './db/client.js';

export function createTestDatabase() {
  const directory = mkdtempSync(join(tmpdir(), 'inventory-api-'));
  const db = openDatabase(join(directory, 'test.db'));

  return {
    db,
    cleanup() {
      db.$client.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
}
