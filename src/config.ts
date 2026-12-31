export function loadConfig() {
  const port = process.env.PORT ?? '3000';
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error(
      `PORT must be an integer from 1 to 65535, received "${port}"`,
    );
  }

  const databasePath = process.env.DATABASE_PATH ?? './data/inventory.db';
  if (databasePath.trim() === '') {
    throw new Error('DATABASE_PATH must not be empty');
  }

  const cookieSecure = process.env.COOKIE_SECURE ?? 'true';
  if (cookieSecure !== 'true' && cookieSecure !== 'false') {
    throw new Error(
      `COOKIE_SECURE must be "true" or "false", received "${cookieSecure}"`,
    );
  }

  return {
    port: Number(port),
    databasePath,
    cookieSecure: cookieSecure === 'true',
    // Validated only when there is no administrator yet.
    administrator: {
      username: process.env.ADMIN_USERNAME,
      password: process.env.ADMIN_PASSWORD,
    },
  };
}
