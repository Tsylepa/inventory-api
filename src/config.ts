export function loadConfig() {
  const port = process.env.PORT ?? '3000';
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error(
      `PORT must be an integer from 1 to 65535, received "${port}"`,
    );
  }

  const cookieSecure = process.env.COOKIE_SECURE ?? 'true';
  if (cookieSecure !== 'true' && cookieSecure !== 'false') {
    throw new Error(
      `COOKIE_SECURE must be "true" or "false", received "${cookieSecure}"`,
    );
  }

  const registrationPageUrl = process.env.REGISTRATION_PAGE_URL;
  if (
    registrationPageUrl !== undefined &&
    !isRegistrationPageUrl(registrationPageUrl)
  ) {
    throw new Error(
      `REGISTRATION_PAGE_URL must be an http or https URL without a fragment, received "${registrationPageUrl}"`,
    );
  }

  return {
    port: Number(port),
    databasePath: loadDatabasePath(),
    cookieSecure: cookieSecure === 'true',
    registrationPageUrl,
    // Validated only when there is no administrator yet.
    administrator: {
      username: process.env.ADMIN_USERNAME,
      password: process.env.ADMIN_PASSWORD,
    },
  };
}

export function loadDatabasePath() {
  const databasePath = process.env.DATABASE_PATH ?? './data/inventory.db';
  if (databasePath.trim() === '') {
    throw new Error('DATABASE_PATH must not be empty');
  }
  return databasePath;
}

/** The fragment must be free, because links put the invitation code there. */
function isRegistrationPageUrl(value: string) {
  return (
    /^https?:\/\//i.test(value) && URL.canParse(value) && !value.includes('#')
  );
}
