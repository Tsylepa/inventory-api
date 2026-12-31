import { createHash } from 'node:crypto';
import { normalizeUsername } from '../users/credentials.js';

const maxFailures = 5;
const windowMs = 15 * 60 * 1000;

/**
 * Counts failed logins per username, in memory. The window starts at the first
 * failure and is not extended by later ones.
 */
export function createLoginThrottle() {
  // A new window is always added at the end, so the oldest ones come first.
  const windows = new Map<string, { failures: number; endsAt: number }>();

  function discardExpired() {
    const now = Date.now();
    for (const [key, { endsAt }] of windows) {
      if (endsAt > now) break;
      windows.delete(key);
    }
  }

  return {
    isBlocked(username: string) {
      discardExpired();
      const window = windows.get(keyOf(username));
      return window !== undefined && window.failures >= maxFailures;
    },

    recordFailure(username: string) {
      discardExpired();
      const key = keyOf(username);
      const window = windows.get(key);
      if (window) window.failures++;
      else windows.set(key, { failures: 1, endsAt: Date.now() + windowMs });
    },

    reset(username: string) {
      windows.delete(keyOf(username));
    },
  };
}

/** A hash, so that very long usernames do not take up memory. */
function keyOf(username: string) {
  return createHash('sha256')
    .update(normalizeUsername(username))
    .digest('base64');
}
