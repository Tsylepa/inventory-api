# 04: Employee registration by invitation

Status: ready-for-agent

**Spec:** [Authentication](../spec.md)

**Blocked by:** 01, 02

## What to build

The administrator creates an invitation and receives a code and, if configured, a link containing it. A new employee registers with the code, chooses a username and password, and is logged in at once. Employees cannot create invitations.

## Acceptance criteria

- [ ] `POST /invitations` responds 201 with `id`, `code` and `expiresAt` for the administrator, 403 for an employee and 401 without a session.
- [ ] If `REGISTRATION_PAGE_URL` is set, the response also has a `link` with the code in the URL fragment. Otherwise there is no `link`. An invalid URL stops the server from starting.
- [ ] The code is a random secret as strong as a session token, and the database stores only its SHA-256 hash.
- [ ] `POST /register` with a valid code creates an employee, sets the session cookie and responds 201 with `id`, `username` and `role`.
- [ ] Registration cleans up sessions in the same way as login.
- [ ] A malformed body or a username or password that breaks the rules responds 400 and does not use up the invitation.
- [ ] An unknown, used or expired code responds with the same 403. The code is checked before the username.
- [ ] A taken username, compared case-insensitively, responds 409 and does not use up the invitation.
- [ ] An invitation works once, even with concurrent registrations, and expires after seven days.
- [ ] `POST /register` works without a session and with an invalid cookie.
- [ ] The README and the example environment file describe `REGISTRATION_PAGE_URL`.
- [ ] Automated tests cover this behaviour.

## How to verify

1. Set `REGISTRATION_PAGE_URL`, for example to `http://localhost:3000/register`, and start the server.
2. As the administrator, `POST /invitations`: 201 with a code and a link that ends in `#code=` and the code.
3. `POST /register` with a wrong code: 403.
4. `POST /register` with the right code and the administrator's username: 409.
5. `POST /register` with the same code and a new username: 201 and a cookie.
6. With that cookie, `GET /me`: 200 and the `employee` role. `POST /invitations`: 403.
7. `POST /register` with the same code and another username: 403.
