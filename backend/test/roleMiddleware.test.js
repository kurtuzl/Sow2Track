// roleMiddleware (PostgreSQL) behavior tests. Same stubbing approach as
// userController.test.js: the shared pool's .query() is reassigned to a
// response queue consumed in call order. No real database connection is
// made, and no Firestore mock is needed — this middleware is pure
// PostgreSQL now.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { requireRole } = require("../src/middleware/roleMiddleware");

function queueResponses(responses) {
  let i = 0;
  const calls = [];
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    const next = responses[i++];
    if (next instanceof Error) throw next;
    return next;
  };
  return calls;
}

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

const USER_ROW = {
  uid: "owner-1",
  email: "owner@example.com",
  display_name: "Kurt",
  role: "Owner",
  farm_id: "farm-1",
  migrated_farm_id: "farm-1",
  pending_farm_name: null,
  language: "en",
  notification_settings: { farrowingReminders: true },
  created_at: new Date("2026-01-01T00:00:00.000Z"),
  updated_at: new Date("2026-01-01T00:00:00.000Z")
};

test("requireRole — 404 when no profile row exists", async () => {
  queueResponses([{ rows: [] }]);
  const req = { user: { uid: "owner-1" } };
  const res = makeRes();
  let nextCalled = false;

  await requireRole(["Owner"])(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 404);
  assert.equal(nextCalled, false);
});

test("requireRole — 403 when the caller's role isn't allowed", async () => {
  queueResponses([{ rows: [{ ...USER_ROW, role: "Caretaker" }] }]);
  const req = { user: { uid: "owner-1" } };
  const res = makeRes();
  let nextCalled = false;

  await requireRole(["Owner"])(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 403);
  assert.equal(nextCalled, false);
});

test("requireRole — calls next() and sets req.userProfile (camelCase) when the role is allowed", async () => {
  const calls = queueResponses([{ rows: [USER_ROW] }]);
  const req = { user: { uid: "owner-1" } };
  const res = makeRes();
  let nextCalled = false;

  await requireRole(["Owner", "Caretaker"])(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.match(calls[0].sql, /SELECT \* FROM users WHERE uid = \$1/);
  assert.deepEqual(calls[0].params, ["owner-1"]);
  assert.deepEqual(req.userProfile, {
    uid: "owner-1",
    email: "owner@example.com",
    displayName: "Kurt",
    role: "Owner",
    farmId: "farm-1",
    pendingFarmName: null,
    language: "en",
    notificationSettings: { farrowingReminders: true },
    createdAt: USER_ROW.created_at,
    updatedAt: USER_ROW.updated_at
  });
  // migratedFarmId never appeared on the Firestore document this replaces —
  // it is PostgreSQL-only bookkeeping, so it must not leak into req.userProfile.
  assert.equal("migratedFarmId" in req.userProfile, false);
});

test("requireRole — 500 on a database error", async () => {
  queueResponses([new Error("connection refused")]);
  const req = { user: { uid: "owner-1" } };
  const res = makeRes();
  let nextCalled = false;

  await requireRole(["Owner"])(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 500);
  assert.equal(nextCalled, false);
});
