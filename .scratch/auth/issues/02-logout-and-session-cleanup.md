# 02: Logout and session cleanup

Status: ready-for-agent

**Spec:** [Authentication](../spec.md)

**Blocked by:** 01

## What to build

A user can log out on the current device without affecting other devices. Logging in again from the same browser replaces its previous session, and expired sessions do not pile up in the database.

## Acceptance criteria

- [ ] `POST /logout` deletes the current session, clears the cookie and responds 204.
- [ ] `POST /logout` without a valid session responds 401.
- [ ] The user's sessions on other devices keep working after logout.
- [ ] A successful login deletes the session that the request's cookie pointed to. A failed login leaves it working.
- [ ] A successful login deletes all expired sessions of all users.
- [ ] Session creation and this cleanup are one shared operation that registration can reuse.
- [ ] Automated tests cover this behaviour. Removal of expired rows cannot be observed through the API, so checking the database directly is acceptable there.

## How to verify

1. Log in twice without sending a cookie, saving the cookies separately as A and B: `GET /me` gives 200 with each.
2. `POST /logout` with A: 204 and a `Set-Cookie` header that clears the cookie.
3. `GET /me` with A: 401. With B: 200.
4. `POST /login` while sending B: 200 and a new cookie C.
5. `GET /me` with B: 401. With C: 200.
6. Optional: set a session's expiry in the database to a past time and log in again. The row is gone.
