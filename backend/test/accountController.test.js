const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  deleteMyAccount,
  signedInRecently,
  OWNER_FARM_TABLES,
} = require("../src/controllers/accountController");

// A fake response that records status + body.
const fakeRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => ((res.body = body), res);
  return res;
};

// pool.query answers the role lookup; pool.connect gives a client whose
// queries are recorded (and can fail on a matching SQL).
const fakeDb = ({ role, name = "Juan", farms = [], links = [], failOn = null }) => {
  const calls = [];
  pool.query = async (sql) => {
    if (/SELECT role, display_name FROM users/.test(sql)) return { rows: role ? [{ role, display_name: name }] : [] };
    return { rows: [] };
  };
  pool.connect = async () => ({
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (failOn && failOn.test(sql)) {
        const error = new Error("blocked");
        error.code = "23503";
        throw error;
      }
      if (/SELECT id FROM farms WHERE owner_id/.test(sql)) return { rows: farms };
      if (/FROM caretakers WHERE caretaker_uid/.test(sql)) return { rows: links };
      return { rows: [] };
    },
    release: () => {},
  });
  return calls;
};

const nowSec = () => Math.floor(Date.now() / 1000);

test("signedInRecently: only a sign-in from the last 5 minutes", () => {
  const now = Date.now();
  assert.equal(signedInRecently({ auth_time: Math.floor(now / 1000) - 60 }, now), true);
  assert.equal(signedInRecently({ auth_time: Math.floor(now / 1000) - 6 * 60 }, now), false);
  assert.equal(signedInRecently({}, now), false);
});

test("an old sign-in deletes nothing and asks for the password again", async () => {
  const calls = fakeDb({ role: "Owner" });
  const res = fakeRes();
  await deleteMyAccount({ user: { uid: "o1", auth_time: nowSec() - 3600 } }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, "recent-login-required");
  assert.equal(calls.length, 0);
});

test("Owner: every farm's records are erased child-first, then the farms and the account", async () => {
  const calls = fakeDb({ role: "Owner", farms: [{ id: "f1" }] });
  const res = fakeRes();
  await deleteMyAccount({ user: { uid: "o1", auth_time: nowSec() } }, res);

  const sql = calls.map((c) => c.sql);
  assert.equal(sql[0], "BEGIN");
  const order = OWNER_FARM_TABLES.map((t) => sql.findIndex((s) => s === `DELETE FROM ${t} WHERE farm_id = $1`));
  assert.ok(order.every((i) => i > 0), "every farm table is cleared");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "in the safe order");
  const farmsAt = sql.indexOf("DELETE FROM farms WHERE owner_id = $1");
  const userAt = sql.indexOf("DELETE FROM users WHERE uid = $1");
  assert.ok(farmsAt > order[order.length - 1] && userAt > farmsAt);
  assert.equal(sql[sql.length - 1], "COMMIT");
});

test("Caretaker with records: leaves the farm, the Owner is told, a nameless shell stays", async () => {
  const calls = fakeDb({
    role: "Caretaker",
    links: [{ id: "c1", farm_id: "f1", owner_id: "o1", status: "active" }],
    failOn: /^DELETE FROM users WHERE uid/,
  });
  const res = fakeRes();
  await deleteMyAccount({ user: { uid: "u1", auth_time: nowSec() } }, res);

  const sql = calls.map((c) => c.sql);
  const told = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(told);
  assert.match(told.sql, /caretakerAccountDeleted/);
  assert.deepEqual(told.params.slice(0, 2), ["f1", "o1"]);
  assert.ok(sql.includes("DELETE FROM caretakers WHERE id = $1"));
  assert.ok(sql.includes("ROLLBACK TO SAVEPOINT remove_user"));
  const shell = calls.find((c) => /UPDATE users SET email/.test(c.sql));
  assert.ok(shell, "personal details wiped");
  assert.equal(shell.params[1], "deleted-u1@deleted.sow2track");
  assert.equal(sql[sql.length - 1], "COMMIT");
});

test("a failure rolls everything back — nothing deleted", async () => {
  const calls = fakeDb({ role: "Owner", farms: [{ id: "f1" }], failOn: /DELETE FROM sows/ });
  const res = fakeRes();
  await deleteMyAccount({ user: { uid: "o1", auth_time: nowSec() } }, res);
  assert.equal(res.statusCode, 500);
  assert.ok(calls.some((c) => c.sql === "ROLLBACK"));
  assert.ok(!calls.some((c) => c.sql === "COMMIT"));
});
