// PostgreSQL connection module unit tests. Mirrors sowController.test.js's
// approach: this backend has no test-double for "pg" either, so these check
// the module's shape (it exports a real Pool and a callable health-check)
// rather than live connectivity. Constructing a pg Pool does not open a
// network connection by itself, so no DATABASE_URL is required to run this
// file, and nothing here touches a real database.

const test = require("node:test");
const assert = require("node:assert/strict");
const { Pool } = require("pg");

const { pool, checkDatabaseHealth } = require("../src/config/postgres");

test("postgres config exports a pg Pool instance", () => {
  assert.ok(pool instanceof Pool);
});

test("postgres config exports checkDatabaseHealth as a function", () => {
  assert.equal(typeof checkDatabaseHealth, "function");
});
