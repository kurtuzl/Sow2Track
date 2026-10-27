const { Pool } = require("pg");

// Mirrors src/config/firebase.js: a single shared connection resource
// created once here and reused everywhere it's needed, instead of each
// caller opening its own. Firebase remains the only thing wired into the
// app right now (see src/config/firebase.js) — this module is additive and
// is not yet required by server.js or any controller/route.
if (!process.env.DATABASE_URL) {
  console.warn("DATABASE_URL is not set — PostgreSQL queries will fail until it is configured.");
}

// Neon closes connections that sit idle (and a network blip can cut one):
// drop ours first, and keep in-use ones alive, so a request never gets a
// dead connection (read ECONNRESET).
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  idleTimeoutMillis: 30000,
  keepAlive: true,
});

// Without a listener here, an error on an idle pooled client (e.g. the
// network connection to Neon dropping) is an unhandled 'error' event on the
// Pool's EventEmitter and crashes the whole process. Never logs the
// connection string or any credential — only the driver's own error message.
pool.on("error", (err) => {
  console.error("Unexpected PostgreSQL pool error:", err.message);
});

// Minimal connectivity check. Resolves with the database server's current
// timestamp, or rejects if the database is unreachable/misconfigured.
const checkDatabaseHealth = async () => {
  const result = await pool.query("SELECT NOW()");
  return result.rows[0].now;
};

module.exports = { pool, checkDatabaseHealth };
