# 07: Password reset from the command line

Status: ready-for-agent

**Spec:** [Authentication](../spec.md)

**Blocked by:** 01

## What to build

An operator with access to the server can reset any user's password, including the administrator's. The old password and all of the user's sessions stop working.

## Acceptance criteria

- [ ] A command takes a username, case-insensitively, and reads the new password from a hidden prompt. The password is never accepted as an argument.
- [ ] A successful reset replaces the password and deletes all of the user's sessions. Other users' sessions keep working.
- [ ] A password that breaks the usual rules or an unknown username makes the command fail with a clear message and a non-zero exit code. Nothing changes.
- [ ] The command needs only the database path, not the administrator variables.
- [ ] It works while the server is running, both from source and from the compiled build.
- [ ] The README describes the command, and notes that it does not lift login throttling.
- [ ] Automated tests call the reset operation directly and check the result through HTTP login. The hidden prompt needs no automated test.

## How to verify

1. With the server running, log in as the administrator and save the cookie.
2. Run the command from the README for that username and enter a new password: the typed characters are not shown, and the command reports success.
3. `GET /me` with the saved cookie: 401.
4. `POST /login` with the old password: 401. With the new one: 200.
5. Run the command for a username that does not exist, and again with a password that is too short: both fail with a clear message.
6. `POST /login` with the password from step 2: still 200.
