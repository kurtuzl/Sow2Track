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

// Neon also cuts connections itself (its database sleeps after a few idle
// minutes): the first query after that fails with ECONNRESET even though
// the database is fine. Retry such a query once on a fresh connection —
// only when the connection broke, never for a real SQL error.
const CONNECTION_LOST = new Set(["ECONNRESET", "EPIPE", "ETIMEDOUT", "57P01"]);
const connectionLost = (err) =>
  Boolean(err) &&
  (CONNECTION_LOST.has(err.code) || /Connection terminated|connection.*(closed|ended)/i.test(err.message || ""));
const queryOnce = pool.query.bind(pool);
pool.query = (...args) => {
  // Callback style isn't used here; pass it through untouched.
  if (typeof args[args.length - 1] === "function") return queryOnce(...args);
  return queryOnce(...args).catch((err) => {
    if (!connectionLost(err)) throw err;
    return queryOnce(...args);
  });
};

// Minimal connectivity check. Resolves with the database server's current
// timestamp, or rejects if the database is unreachable/misconfigured.
const checkDatabaseHealth = async () => {
  const result = await pool.query("SELECT NOW()");
  return result.rows[0].now;
};

module.exports = { pool, checkDatabaseHealth };
