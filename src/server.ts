import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db/client.js';

function exitWithError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Failed to start: ${message}`);
  process.exit(1);
}

try {
  const { port, databasePath } = loadConfig();
  const app = createApp(openDatabase(databasePath));

  app.listen(port, (error) => {
    if (error) exitWithError(error);
    console.log(`Listening on port ${port}`);
  });
} catch (error) {
  exitWithError(error);
}
