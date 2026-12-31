# 03: Login throttling

Status: done

**Spec:** [Authentication](../archive/spec.md)

**Blocked by:** 01

## What to build

Guessing a password is limited: after 5 failed attempts for one username within 15 minutes, login for that username is refused until the window ends. Sessions that already exist keep working.

## Acceptance criteria

- [x] After 5 failed attempts for a username within 15 minutes, `POST /login` responds 429 until the window ends, even with the correct password.
- [x] Usernames that differ only in letter case share one counter. Different usernames have separate counters.
- [x] Unknown usernames are limited in the same way, so 429 does not reveal whether a user exists.
- [x] Concurrent attempts cannot get around the limit.
- [x] A successful login resets the counter.
- [x] Existing sessions of a throttled user keep working.
- [x] Counters are kept in memory, and expired ones are discarded so that memory does not grow without bound.
- [x] Automated tests cover this behaviour, using a substituted clock for the 15-minute window.

## How to verify

1. Log in and save the cookie.
2. `POST /login` with a wrong password five times: 401 each time.
3. `POST /login` with the correct password: 429.
4. `GET /me` with the saved cookie: 200.
5. Repeat step 2 with a username that does not exist: the sixth attempt also gives 429.
6. Restart the server and log in with the correct password: 200.
7. Fail four times, log in successfully, then fail twice more: both failures give 401, not 429.
