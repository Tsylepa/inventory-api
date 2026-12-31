import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db/client.js';
import { ensureAdministrator } from './users/administrator.js';

function exitWithError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Failed to start: ${message}`);
  process.exit(1);
}

try {
  const {
    port,
    databasePath,
    cookieSecure,
    registrationPageUrl,
    administrator,
  } = loadConfig();
  const db = openDatabase(databasePath);
  await ensureAdministrator(db, administrator);
  const app = createApp(db, { cookieSecure, registrationPageUrl });

  app.listen(port, (error) => {
    if (error) exitWithError(error);
    console.log(`Listening on port ${port}`);
  });
} catch (error) {
  exitWithError(error);
}
