# inventory-api

Inventory management API for a small shop. Currently a skeleton: a server, a database connection and a health check.

## Setup

Requires Node 24.

```sh
nvm install
npm ci
cp .env.example .env # optional, the defaults work as is
npm run dev
```

Check that the server is running:

```sh
curl -i http://localhost:3000/health
```

It responds `200 {"status":"ok"}`, or `503 {"status":"error"}` if the database is unavailable.

## Configuration

Set through environment variables or `.env`. The server refuses to start if a value is invalid.

| Variable        | Default               | Description          |
| --------------- | --------------------- | -------------------- |
| `PORT`          | `3000`                | HTTP port            |
| `DATABASE_PATH` | `./data/inventory.db` | SQLite database file |

## Commands

| Command               | Description                                   |
| --------------------- | --------------------------------------------- |
| `npm run dev`         | Run from source and restart on changes        |
| `npm run build`       | Compile to `dist/`                            |
| `npm start`           | Run the compiled server                       |
| `npm test`            | Run the tests                                 |
| `npm run typecheck`   | Check types                                   |
| `npm run lint`        | Run ESLint and check formatting               |
| `npm run format`      | Format the code with Prettier                 |
| `npm run db:generate` | Generate an SQL migration from schema changes |

There are no tables yet. Add them to `src/db/schema.ts`. Applying migrations at server startup will be added together with the first table.
