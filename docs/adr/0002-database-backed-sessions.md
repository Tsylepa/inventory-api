# Use database-backed sessions instead of JWTs

Users authenticate with a random session token kept in a cookie, and the server looks the session up in SQLite on every authenticated request. We chose this over stateless JWTs because access must be revocable immediately: deleting the session row is enough to invalidate its token. We accept a database query per request, which is cheap with a local SQLite file. The database stores only a SHA-256 hash of the token, so a leaked database file or backup does not contain usable tokens.
