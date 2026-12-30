# 01: Administrator login and protection by default

Status: ready-for-agent

**Spec:** [Authentication](../spec.md)

**Blocked by:** None (can start immediately)

## What to build

On first start the server applies database migrations and creates the administrator from configuration. The administrator logs in with a username and password, receives a session cookie valid for seven days, and can ask the API who is logged in. Every endpoint except the public ones requires a valid session, including endpoints added later.

## Acceptance criteria

- [ ] Migrations are committed and applied at startup, both when running from source and from the compiled build. Test databases use the same migrations, and foreign keys are enforced.
- [ ] If there is no administrator, the server creates one from `ADMIN_USERNAME` and `ADMIN_PASSWORD`. If they are missing or break the username or password rules, it does not start and says why.
- [ ] Once an administrator exists, both variables are ignored and may be absent. The database allows at most one administrator.
- [ ] Passwords are hashed with Node's built-in Argon2id using the parameters in the spec, which are stored with the hash. The required Node version is `^24.7.0`.
- [ ] `POST /login` responds 200 with `id`, `username` and `role`, and sets the session cookie. The username is case-insensitive.
- [ ] A malformed login body responds 400. An unknown username and a wrong password give the same 401, and both cost one password hash.
- [ ] The cookie has the attributes listed in the spec. `COOKIE_SECURE` defaults to `true`, and an invalid value stops the server from starting.
- [ ] The database stores only the SHA-256 hash of the session token.
- [ ] `GET /me` responds 200 with the current user. The user and role are available to request handlers.
- [ ] A missing, forged, deleted or expired session responds 401. A session expires seven days after creation and is not extended by use.
- [ ] An unknown path responds 401 without a session and 404 with one. `GET /health` and `POST /login` work even with an invalid cookie.
- [ ] The README and the example environment file describe the new variables and the now required local `.env`.
- [ ] Automated tests cover this behaviour at the seams named in the spec.

## How to verify

1. Start with an empty database and no `ADMIN_USERNAME` or `ADMIN_PASSWORD`: the server exits with a clear message.
2. Set both variables and `COOKIE_SECURE=false`, then start the server again: it starts.
3. `GET /health` without a cookie: 200. `GET /me` and `GET /unknown` without a cookie: 401.
4. `POST /login` with a wrong password: 401. With the correct one: 200 and a `Set-Cookie` header.
5. With that cookie, `GET /me`: 200 and the `administrator` role. `GET /unknown`: 404.
6. Remove both administrator variables and restart: the server starts, and the same cookie still works.
7. Delete the session row from the database: the same cookie now gives 401.
