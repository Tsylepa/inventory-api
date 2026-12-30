# 05: List and revoke pending invitations

Status: ready-for-agent

**Spec:** [Authentication](../spec.md)

**Blocked by:** 04

## What to build

The administrator sees which invitations can still be used and can revoke any of them, for example when a code was sent to the wrong person.

## Acceptance criteria

- [ ] `GET /invitations` responds 200 with the `id` and `expiresAt` of each pending invitation. Codes are never included.
- [ ] Used, revoked and expired invitations are not listed.
- [ ] `DELETE /invitations/:id` revokes a pending invitation and responds 204.
- [ ] Revoking an unknown, used, expired or already revoked invitation responds 404.
- [ ] Registration with a revoked code responds with the same 403 as any other invalid code.
- [ ] Both endpoints respond 403 to an employee and 401 without a session.
- [ ] Automated tests cover this behaviour.

## How to verify

1. As the administrator, create two invitations. `GET /invitations` lists both, without codes.
2. `DELETE /invitations/:id` for the first: 204. Repeat the request: 404.
3. `POST /register` with the first code: 403.
4. `POST /register` with the second code: 201.
5. `GET /invitations` as the administrator: neither invitation is listed.
6. With the new employee's cookie, `GET /invitations`: 403.
