# 06: List, disable and enable users

Status: ready-for-agent

**Spec:** [Authentication](../spec.md)

**Blocked by:** 04

## What to build

The administrator sees all users and can disable an employee, who immediately loses access on every device. The employee's record remains, and access can be enabled again.

## Acceptance criteria

- [ ] `GET /users` responds 200 with the `id`, `username`, `role` and `disabled` state of every user. Password hashes are never included.
- [ ] `POST /users/:id/disable` responds 204 and deletes all of the employee's sessions.
- [ ] A disabled user cannot log in and gets the same 401 as for a wrong password. Disabling a user while their login is in progress does not leave them with a session.
- [ ] `POST /users/:id/enable` responds 204 and lets the employee log in again with the same password. Old sessions are not restored.
- [ ] Disabling a disabled user or enabling an enabled one responds 204 and changes nothing.
- [ ] Disabling the administrator responds 409, and their access is unaffected.
- [ ] An unknown user responds 404.
- [ ] All three endpoints respond 403 to an employee and 401 without a session.
- [ ] Automated tests cover this behaviour.

## How to verify

1. Register an employee through an invitation and save the cookie.
2. As the administrator, `GET /users`: the administrator and the employee are listed, neither disabled.
3. `POST /users/:id/disable` for the employee: 204.
4. With the employee's cookie, `GET /me`: 401. `POST /login` with their correct password: 401.
5. `POST /users/:id/enable`: 204. Now the same login gives 200, while the old cookie still gives 401.
6. `POST /users/:id/disable` with the administrator's own id: 409.
7. With the employee's new cookie, `GET /users`: 403.
