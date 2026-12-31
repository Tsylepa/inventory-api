import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { loadDatabasePath } from './config.js';
import { openDatabase } from './db/client.js';
import { resetPassword } from './users/password-reset.js';

try {
  const [username, ...rest] = process.argv.slice(2);
  // Does not repeat the arguments, because one of them may be a password.
  if (!username || rest.length > 0) {
    throw new Error('expected one argument, the username');
  }
  const databasePath = loadDatabasePath();
  // Opening a missing file would create an empty database.
  if (!existsSync(databasePath)) {
    throw new Error(`there is no database at "${databasePath}"`);
  }

  const password = await promptHidden(`New password for "${username}": `);
  const db = openDatabase(databasePath);
  await resetPassword(db, username, password);
  db.$client.close();
  console.log('The password has been reset and all sessions have been ended');
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Failed to reset the password: ${message}`);
  process.exitCode = 1;
}

/** Reads a line from the terminal without showing what is typed. */
function promptHidden(prompt: string) {
  if (!process.stdin.isTTY) {
    throw new Error('the password can only be entered in a terminal');
  }
  // readline echoes the input to its output, so it gets one that discards it.
  const output = new Writable({ write: (_chunk, _encoding, done) => done() });
  const readline = createInterface({
    input: process.stdin,
    output,
    terminal: true,
  });
  process.stderr.write(prompt);

  return new Promise<string>((resolve, reject) => {
    readline.once('line', (line) => {
      resolve(line);
      readline.close();
    });
    // Ctrl+C or Ctrl+D. Has no effect after a line has been read.
    readline.once('close', () => {
      process.stderr.write('\n');
      reject(new Error('cancelled'));
    });
  });
}
