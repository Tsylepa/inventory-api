# Authentication

Status: ready-for-agent

## Problem Statement

The API has no notion of who is calling it. Anyone who can reach it could read and change the shop's inventory as soon as inventory endpoints exist. The shop needs only its own people to have access, needs control over who joins, and needs to cut off access immediately when someone leaves or a device is lost.

## Solution

Users log in with a username and password and stay logged in on that device for seven days. Everything except the health check, login and registration requires a session, and new endpoints are protected without extra work.

The shop has one administrator, created when the server first starts. The administrator creates single-use invitations and passes the invitation code, or a link containing it, to new employees. An employee registers with that code, chooses a username and password, and is logged in at once. The administrator can revoke unused invitations and disable or re-enable employees.

## User Stories

### Logging in and out

1. As a user, I want to log in with my username and password, so that I can use the API.
2. As a user, I want my username to work regardless of letter case, so that a capital letter does not stop me logging in.
3. As a user, I want to stay logged in for seven days, so that I do not enter my password for every shift.
4. As a user, I want to be logged in on several devices at once, so that logging in on a computer does not log me out on a tablet.
5. As a user, I want to log out, so that the next person on a shared device cannot act as me.
6. As a user, I want logging out to affect only the current device, so that my other devices keep working.
7. As a user, I want the frontend to find out who is logged in and with which role, so that it shows the right screen after a reload.
8. As a user, I want a clear response when my session has expired, so that the frontend can ask me to log in again.
9. As a user, I want to be told when there were too many failed attempts, so that I know to wait rather than keep trying.

### Joining the shop

10. As an administrator, I want to create an invitation, so that a new employee can register.
11. As an administrator, I want to receive the invitation code, so that I can pass it on through any channel.
12. As an administrator, I want to receive a link containing the code, so that the new employee does not have to type it.
13. As an administrator, I want to see when an invitation expires, so that I can tell the new employee how long they have.
14. As an administrator, I want each invitation to work only once, so that a forwarded code does not let in a second person.
15. As an administrator, I want to list pending invitations, so that I know which ones can still be used.
16. As an administrator, I want to revoke a pending invitation, so that a code sent to the wrong person stops working.
17. As a new employee, I want to register with an invitation code, so that I can get access without waiting for someone to set up my credentials.
18. As a new employee, I want to choose my own username and password, so that nobody else knows my password.
19. As a new employee, I want to be logged in right after registering, so that I do not enter the same credentials twice.
20. As a new employee, I want to try another username if mine is taken, so that a clash does not waste my invitation.
21. As a new employee, I want a link preview in a messenger not to use up my invitation, so that the link still works when I open it.

### Controlling access

22. As an administrator, I want to list users with their role and whether they are disabled, so that I can see who has access.
23. As an administrator, I want to disable an employee, so that a person who left loses access immediately on every device.
24. As an administrator, I want a disabled employee's record to remain, so that future inventory records can still refer to them.
25. As an administrator, I want to re-enable an employee, so that a returning person keeps their username.
26. As an administrator, I want to be protected from disabling myself, so that the shop is never left without an administrator.
27. As an administrator, I want to do everything an employee can, so that I do not need a second login.
28. As a shop owner, I want employees to be refused administrative actions, so that only the administrator controls access.

### Operating the server

29. As an operator, I want the administrator to be created at first start from configuration, so that no default password exists in the repository.
30. As an operator, I want the server to refuse to start with a clear message if there is no administrator and no credentials for one, so that I do not run an unusable API.
31. As an operator, I want the administrator settings to be ignored once an administrator exists, so that I can remove the password from the configuration.
32. As an operator, I want to reset any user's password from the server's command line, so that a forgotten password can be recovered, including the administrator's.
33. As an operator, I want to type the new password into a hidden prompt, so that it does not remain in shell history.
34. As an operator, I want a password reset to end all of the user's sessions, so that a stolen password or session stops working.
35. As an operator, I want to invalidate a session by deleting it from the database, so that revocation needs no other mechanism.
36. As an operator, I want a leaked database file not to reveal passwords or usable tokens and codes, so that a lost backup does not give access.
37. As an operator, I want database migrations to be applied at startup, so that deployment needs no separate step.
38. As an operator, I want cookies to require HTTPS by default, so that a forgotten setting is not a security hole.

### Developing the API

39. As a developer, I want every new endpoint to require a session by default, so that forgetting to protect it is not possible.
40. As a developer, I want the current user and their role to be available to request handlers, so that endpoints can use them without looking up the session again.
41. As a developer, I want to run the API locally over plain HTTP, so that I do not need a certificate for development.

## Implementation Decisions

### Protection

- The public endpoints are registered first, then a single authentication middleware, then everything else, including the 404 handler. The public endpoints are `GET /health`, `POST /login` and `POST /register`; they work even when the request carries an invalid cookie.
- An unauthenticated request to an unknown path therefore responds 401; an authenticated one responds 404. The existing test for unknown paths changes accordingly.
- Administrative endpoints also check the role. An employee receives 403.
- Errors keep the existing JSON shape: an object with a single `error` string.

### API contract

| Endpoint                   | Access        | Success                                                       | Errors                                       |
| -------------------------- | ------------- | ------------------------------------------------------------- | -------------------------------------------- |
| `POST /register`           | public        | 201, user, sets cookie                                        | 400, 403 invalid code, 409 username is taken |
| `POST /login`              | public        | 200, user, sets cookie                                        | 400, 401, 429                                |
| `POST /logout`             | user          | 204, session deleted, cookie cleared                          | 401                                          |
| `GET /me`                  | user          | 200, user                                                     | 401                                          |
| `POST /invitations`        | administrator | 201, `id`, `code`, `expiresAt`, and `link` if configured      | 401, 403                                     |
| `GET /invitations`         | administrator | 200, pending invitations with `id` and `expiresAt`, no codes  | 401, 403                                     |
| `DELETE /invitations/:id`  | administrator | 204                                                           | 401, 403, 404 if there is no such pending one |
| `GET /users`               | administrator | 200, all users with `id`, `username`, `role` and `disabled`   | 401, 403                                     |
| `POST /users/:id/disable`  | administrator | 204, all of the user's sessions deleted                       | 401, 403, 404, 409 for the administrator     |
| `POST /users/:id/enable`   | administrator | 204                                                           | 401, 403, 404                                |

- "User" in a response means `id`, `username` and `role`.
- Login and registration take a JSON body with `username` and `password`; registration also takes `code`. A malformed body responds 400.
- Login responds with the same 401 for an unknown username, a wrong password and a disabled user. An unknown username still costs one password hash, so response time does not reveal whether it exists.
- After the body is validated, registration checks the invitation code before the username, so a person without a valid code cannot learn which usernames exist. An unknown, used, revoked or expired code gives the same 403.

### Sessions

- See ADR 0002. The token is 256 random bits, kept only in the cookie. The database stores its SHA-256 hash.
- A session expires seven days after it is created and is never extended. The server rejects an expired session even if its row still exists.
- The cookie has `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, no `Domain` and a seven-day lifetime. `Secure` can be turned off by configuration.
- `SameSite=Strict` is the CSRF protection; there is no separate CSRF token. The frontend shares an origin with the API, so CORS is not enabled.
- Every successful login or registration deletes all expired sessions and the session the request's cookie pointed to, then creates a new one. There is no background cleanup.

### Users and passwords

- A username is 3-32 characters: Latin letters, digits, `.`, `_` and `-`. It is converted to lowercase on input and stored in lowercase.
- A password is 12-128 characters with no composition rules.
- Passwords are hashed with the asynchronous Argon2id built into Node: 19 MiB of memory, 2 passes, parallelism 1, with a random salt for each password. The parameters are stored with the hash so that they can be strengthened later.
- The required Node version becomes `^24.7.0`, the first Node 24 release with built-in Argon2.
- Password hashing is asynchronous while database calls are synchronous. Conditions that may change during hashing (the user is not disabled, the invitation is still valid, the username is free) are checked again in the transaction that writes the result.

### Login throttling

- After 5 failed attempts for one username within 15 minutes, login responds 429 until the window ends, even with the correct password. Unknown usernames are treated the same way.
- Concurrent attempts must not get around the limit.
- A successful login resets the counter.
- Counters are kept in memory, and expired ones are discarded so that memory does not grow without bound. A restart clears them; a password reset does not.
- Accepted cost: someone who knows a username can temporarily block that user from logging in. Existing sessions keep working.

### Invitations

- An invitation code is a random secret of the same strength as a session token. The database stores only its SHA-256 hash, so the code is shown once, when the invitation is created.
- An invitation expires after seven days, works once and always grants the employee role.
- Creating the user, using up the invitation and creating the session happen in one transaction. A taken username does not use up the invitation.
- The link is the configured registration page URL with the code in the fragment, as `#code=...`. The fragment is not sent to servers, so the code stays out of access logs. The frontend reads it and calls `POST /register`; opening the link does not use up the invitation.
- The API does not send messages. The administrator passes the code or link on.

### Administrator

- There is exactly one administrator, created at startup if none exists. If none exists and the credentials are missing or break the username or password rules, the server does not start and says why.
- Once an administrator exists, the credentials in the configuration are ignored. Changing them does not change the administrator.

### Command line

- One command resets the password of a user given by username. It reads the new password from a hidden prompt, applies the usual password rules and deletes all of the user's sessions. It fails with a clear message if there is no such user.
- The command needs only the database path, not the administrator credentials.

### Configuration

| Variable                | Default | Description                                                    |
| ----------------------- | ------- | -------------------------------------------------------------- |
| `COOKIE_SECURE`         | `true`  | `false` allows the cookie over plain HTTP for local development |
| `ADMIN_USERNAME`        | none    | Required while there is no administrator                       |
| `ADMIN_PASSWORD`        | none    | Required while there is no administrator                       |
| `REGISTRATION_PAGE_URL` | none    | Frontend registration page; without it responses have no link   |

- An invalid value stops the server from starting, like the existing settings.
- A local `.env` file is no longer optional. The README and the example environment file are updated.

### Database

- Three tables: users (username, password hash, role, disabled state), sessions (token hash, user, expiry) and invitations (code hash, expiry, whether it was used). Usernames, token hashes and code hashes are unique.
- The database allows at most one administrator.
- Foreign keys are enforced; SQLite requires this to be enabled for each connection.
- Migrations are generated with the existing script, committed, and applied at startup. They must be found both when running from source and from the compiled build. Test databases apply the same migrations.

## Testing Decisions

- A good test checks what a client can observe: status, body, cookie and the effect on later requests. It does not check table contents, internal calls or module structure.
- The main seam is HTTP requests to the app created by `createApp`, with a temporary SQLite database. The existing health and unknown-path tests are the prior art, including the test database helper.
- Two operations have no endpoint: creating the administrator at startup and resetting a password. Tests call their functions directly and check the result through HTTP login. The hidden prompt remains a thin wrapper without an automated test.
- Expiry of sessions, invitations and the throttling window is tested by substituting the clock, not by waiting.
- Tests cover at least:
  - protection by default, including an unknown path and an expired, deleted or forged session;
  - cookie attributes, with `Secure` on and off;
  - login, logout and several sessions at once;
  - identical 401 responses for all login failures;
  - throttling, its reset after a successful login and its end after 15 minutes;
  - registration, including used, revoked and expired codes, a taken username that keeps the invitation valid, and immediate login;
  - role checks on every administrative endpoint;
  - disabling and enabling an employee, and refusal to disable the administrator;
  - administrator creation, missing or invalid credentials, and credentials ignored on later starts;
  - password reset ending all sessions.

## Out of Scope

- Roles other than employee and administrator, more than one administrator, and transferring the role.
- Email addresses and sending codes or links by the API.
- Changing or resetting a password through the API.
- Viewing sessions or ending individual ones, other than by logging out.
- Changing a username or deleting a user.
- The frontend, including the registration page.
- CORS and multi-factor authentication.
- Throttling by IP address and limits shared between several servers.

## Further Notes

- Terms follow `GLOSSARY.md`: User, Employee, Administrator, Invitation, Invitation code, Session.
- ADR 0001 accepts that database queries block the event loop. The session lookup adds one short query to each authenticated request, which fits that decision.
