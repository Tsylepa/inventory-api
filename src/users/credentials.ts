/** Returns what is wrong with a new username, or undefined if it is valid. */
export function usernameProblem(username: string) {
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(username)) {
    return 'must be 3-32 characters: Latin letters, digits, ".", "_" or "-"';
  }
}

/** Returns what is wrong with a new password, or undefined if it is valid. */
export function passwordProblem(password: string) {
  const { length } = [...password];
  if (length < 12 || length > 128) return 'must be 12-128 characters';
}

export function normalizeUsername(username: string) {
  return username.toLowerCase();
}
