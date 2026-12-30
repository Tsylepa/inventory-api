export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const port = env.PORT ?? '3000';
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error(
      `PORT must be an integer from 1 to 65535, received "${port}"`,
    );
  }

  const databasePath = env.DATABASE_PATH ?? './data/inventory.db';
  if (databasePath.trim() === '') {
    throw new Error('DATABASE_PATH must not be empty');
  }

  return { port: Number(port), databasePath };
}
