# inventory-api

Inventory management API for a small shop. It has a health check, login, registration by invitation, products, receipts, issues and movement history.

## Setup

Requires Node 24.7 or a later 24.x release.

```sh
nvm install
npm ci
cp .env.example .env
```

Set `ADMIN_PASSWORD` in `.env`, then start the server:

```sh
npm run dev
```

Check that the server is running:

```sh
curl -i http://localhost:3000/health
```

It responds `200 {"status":"ok"}`, or `503 {"status":"error"}` if the database is unavailable.

Log in as the administrator and check who is logged in:

```sh
curl -i -c cookies.txt -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"<your password>"}' http://localhost:3000/login
curl -i -b cookies.txt http://localhost:3000/me
```

## Authentication

Every endpoint except `GET /health`, `POST /login` and `POST /register` requires a session and responds `401` without one. Login and registration set a session cookie that lasts seven days, and `POST /logout` ends the current session. Any session can also be ended by deleting its row from the `sessions` table.

After 5 failed logins for one username within 15 minutes, `POST /login` responds `429` for that username until the 15 minutes end, even with the correct password. Existing sessions keep working. The counters are kept in memory, so a restart clears them.

Register new endpoints in `src/app.ts` after `requireSession` to protect them. Their handlers can read the logged-in user from `res.locals.user`. Add `requireAdministrator` to a route that only the administrator may use; it responds `403` to an employee.

### Inviting employees

The administrator creates an invitation and passes its code on to the new employee:

```sh
curl -i -b cookies.txt -X POST http://localhost:3000/invitations
```

The code is shown only in this response, works once and expires after seven days. If `REGISTRATION_PAGE_URL` is set, the response also has a `link` to that page with the code in the fragment (`#code=...`).

List the invitations that can still be used, and revoke one, for example if its code was sent to the wrong person:

```sh
curl -i -b cookies.txt http://localhost:3000/invitations
curl -i -b cookies.txt -X DELETE http://localhost:3000/invitations/<id>
```

The list has only the `id` and `expiresAt` of each invitation. Revoking deletes the invitation, so its code stops working at once.

The employee registers with the code and is logged in at once:

```sh
curl -i -c employee.txt -H 'Content-Type: application/json' \
  -d '{"code":"<code>","username":"worker","password":"<new password>"}' http://localhost:3000/register
```

### Controlling access

The administrator lists all users, and disables an employee who should no longer have access:

```sh
curl -i -b cookies.txt http://localhost:3000/users
curl -i -b cookies.txt -X POST http://localhost:3000/users/<id>/disable
curl -i -b cookies.txt -X POST http://localhost:3000/users/<id>/enable
```

Disabling ends all of the employee's sessions at once and stops them from logging in, but keeps their record. Once enabled, they can log in again with the same password. The administrator cannot be disabled.

### Resetting a password

An operator with access to the server can reset any user's password, including the administrator's. The command works while the server is running and needs only `DATABASE_PATH`:

```sh
npm run reset-password -- <username>      # from the compiled build
npm run reset-password:dev -- <username>  # from source
```

It asks for the new password without showing it, so it must be run in a terminal. The old password and all of the user's sessions stop working at once. If the username is unknown or the password is invalid, the command fails and changes nothing.

A reset does not lift login throttling: after too many failed logins, `POST /login` responds `429` until the 15 minutes end, even with the new password. It does not enable a disabled user either.

## Products

Every logged-in user, employee or administrator, can create, list, change and delete products. Create one and list them all:

```sh
curl -i -b cookies.txt -H 'Content-Type: application/json' \
  -d '{"name":"Яблука","sku":"ap-1","unit":"kg"}' http://localhost:3000/products
curl -i -b cookies.txt http://localhost:3000/products
```

A product is returned as `{ id, name, sku, unit, stock }`. Its stock is calculated from its movements, so a new product has zero stock.

| Field  | Rules                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------ |
| `name` | 1-200 characters without the surrounding spaces, which are removed. It may repeat                      |
| `sku`  | 1-64 characters: Latin letters, digits, `.`, `_`, `-` or `/`. It is unique and converted to upper case |
| `unit` | `pcs`, `kg`, `l` or `m`                                                                                |

All fields are required when creating a product. Invalid data responds `400`, and an SKU that is already taken responds `409`, also when only its letter case differs.

The list has all products, including those with zero stock, ordered by name in Ukrainian alphabetical order and then by SKU.

### Changing and deleting products

Any user can correct a product's name, SKU or unit:

```sh
curl -i -b cookies.txt -X PATCH -H 'Content-Type: application/json' \
  -d '{"name":"Груші"}' http://localhost:3000/products/<id>
```

Send any of `name`, `sku` and `unit`, at least one; the others do not change. The rules are the same as when creating a product. It responds `200` with the product, including its current stock.

Any user can also delete a product, for example one created by mistake:

```sh
curl -i -b cookies.txt -X DELETE http://localhost:3000/products/<id>
```

It responds `204`, and the SKU can be used again.

Once a product has movements, its unit cannot change and it cannot be deleted, even if its stock is zero, so that the history keeps its meaning. Both requests then respond `409` and change nothing. The name and the SKU can still change. An unknown product responds `404`.

### Recording receipts

Any user can record a receipt, which adds to the product's stock:

```sh
curl -i -b cookies.txt -H 'Content-Type: application/json' \
  -d '{"quantity":1.25,"note":"First delivery"}' http://localhost:3000/products/<id>/receipts
```

It responds `201` with `{ movement, stock }`, where `stock` is the stock after the receipt. The movement is `{ id, type, quantity, note, recordedAt, recordedBy }`: `type` is `receipt`, `recordedAt` is a UTC time and `recordedBy` is `{ id, username }`. The server sets the time and the author, who is the logged-in user.

| Field      | Rules                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `quantity` | Required. A number greater than 0 and at most 1,000,000, with at most three decimal places. Whole for a product measured in `pcs`    |
| `note`     | Optional. Text of up to 500 characters without the surrounding spaces, which are removed. `null` in the response if missing or empty |

Invalid data responds `400` and is never rounded. An unknown product responds `404`.

### Recording issues

Any user can record an issue, which takes from the product's stock for any reason, such as sale, damage or loss:

```sh
curl -i -b cookies.txt -H 'Content-Type: application/json' \
  -d '{"quantity":0.5,"note":"Sold"}' http://localhost:3000/products/<id>/issues
```

The fields, their rules, the response and the `400` and `404` errors are the same as for a receipt, except that `type` is `issue`. The `quantity` is positive here too, and `stock` is the stock after the issue.

An issue may take all of the stock, but not more. One that exceeds it responds `409` with `{ error, stock }`, where `stock` is the current stock, and nothing is recorded.

### Viewing the history

Any user can see all movements of a product and who recorded them:

```sh
curl -i -b cookies.txt http://localhost:3000/products/<id>/movements
```

It responds `200` with a list of movements, from the most recently recorded. Each has the same fields as in the response to recording it. Movements of a disabled user keep showing their author. The list is empty if the product has no movements, and an unknown product responds `404`.

### Correcting a mistake

Movements cannot be edited or deleted. Correct a mistaken one by recording the opposite movement with the same quantity, then record the right one. For example, if a receipt of 10 was recorded instead of 1, record an issue of 10 and a receipt of 1. Use the note to explain the correction.

If part of a mistaken receipt has already been issued, the stock may be too low to issue its whole quantity. In that case, record the right receipt first.

## Configuration

Set through environment variables or `.env`. The server refuses to start if a value is invalid.

| Variable                | Default               | Description                                                                                                  |
| ----------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------ |
| `PORT`                  | `3000`                | HTTP port                                                                                                    |
| `DATABASE_PATH`         | `./data/inventory.db` | SQLite database file                                                                                         |
| `COOKIE_SECURE`         | `true`                | `false` allows the session cookie over plain HTTP, for local development only                                |
| `ADMIN_USERNAME`        | none                  | Username of the administrator                                                                                |
| `ADMIN_PASSWORD`        | none                  | Password of the administrator                                                                                |
| `REGISTRATION_PAGE_URL` | none                  | Frontend registration page, an `http` or `https` URL without a fragment. Without it invitations have no link |

The administrator is created when the server starts and there is none in the database, so `ADMIN_USERNAME` and `ADMIN_PASSWORD` are required for the first start. After that they are ignored and can be removed.

A username has 3-32 characters: Latin letters, digits, `.`, `_` or `-`. A password has 12-128 characters.

## Commands

| Command                                    | Description                                   |
| ------------------------------------------ | --------------------------------------------- |
| `npm run dev`                              | Run from source and restart on changes        |
| `npm run build`                            | Compile to `dist/`                            |
| `npm start`                                | Run the compiled server                       |
| `npm run reset-password -- <username>`     | Reset a password, from the compiled build     |
| `npm run reset-password:dev -- <username>` | Reset a password, from source                 |
| `npm test`                                 | Run the tests                                 |
| `npm run typecheck`                        | Check types                                   |
| `npm run lint`                             | Run ESLint and check formatting               |
| `npm run format`                           | Format the code with Prettier                 |
| `npm run db:generate`                      | Generate an SQL migration from schema changes |

Tables are defined in `src/db/schema.ts`. After changing them, run `npm run db:generate` and commit the new files in `drizzle/`. The server applies migrations at startup.
