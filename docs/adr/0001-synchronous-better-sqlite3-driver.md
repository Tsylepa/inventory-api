# Use the synchronous better-sqlite3 driver

The API serves one small shop from a single server with a local SQLite file, so we use Drizzle with `better-sqlite3` rather than `@libsql/client`. It is the simplest option for a local file, but its API is synchronous: queries block the event loop while they run, and moving later to an asynchronous driver (for example, for a remote Turso database) would touch all query code. We accept that cost because we expect queries to be short and have no plans for a remote database.
