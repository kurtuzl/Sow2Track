// farmController (PostgreSQL) behavior tests. Same stubbing approach as
// boarController.test.js: the shared pool's .query() is reassigned to a
// response queue consumed in call order. No Firestore mock is needed at
// all — this file is pure PostgreSQL now (deleteFarm's child-record check
// used to fall back to Firestore for sows/breedings/tasks/health_assessments;
// all five are PostgreSQL-backed now, so that fallback was removed).

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const farmContext = require("../src/utils/farmContext");
const {
  listFarms,
  createFarm,
  updateFarm,
  deleteFarm,
  backfillFarms,
} = require("../src/controllers/farmController");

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

function foreignKeyViolation() {
  const err = new Error("violates foreign key constraint");
  err.code = "23503";
  return err;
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
    },
  };
}

const FARM_ROW = {
  id: "farm-1",
  owner_id: "owner-1",
  farm_name: "Main Farm",
  address: "",
  phone: "",
  description: "",
  status: "active",
  archived_at: null,
  created_at: new Date("2026-01-01T00:00:00.000Z"),
  updated_at: new Date("2026-01-01T00:00:00.000Z"),
};

// listFarms/backfillFarms now delegate farm bootstrapping to the shared
// farmContext.ensureOwnerFarm (also used by farmMiddleware.js) — stubbed
// directly here rather than re-simulating its internal transaction, which
// has its own dedicated tests in farmContext.test.js.
test("listFarms — returns farms and currentFarmId from farmContext.ensureOwnerFarm", async () => {
  const originalEnsureOwnerFarm = farmContext.ensureOwnerFarm;
  farmContext.ensureOwnerFarm = async (uid) => {
    assert.equal(uid, "owner-1");
    return { farms: [farmContext.serializeFarm(FARM_ROW)], currentFarmId: "farm-1" };
  };
  try {
    const req = { user: { uid: "owner-1" } };
    const res = makeRes();

    await listFarms(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.currentFarmId, "farm-1");
    assert.equal(res.body.farms[0].name, "Main Farm");
  } finally {
    farmContext.ensureOwnerFarm = originalEnsureOwnerFarm;
  }
});

test("listFarms — 500 when farmContext.ensureOwnerFarm fails", async () => {
  const originalEnsureOwnerFarm = farmContext.ensureOwnerFarm;
  farmContext.ensureOwnerFarm = async () => {
    throw new Error("connection lost");
  };
  try {
    const req = { user: { uid: "owner-1" } };
    const res = makeRes();

    await listFarms(req, res);

    assert.equal(res.statusCode, 500);
  } finally {
    farmContext.ensureOwnerFarm = originalEnsureOwnerFarm;
  }
});

test("createFarm — 400 when name is missing", async () => {
  const req = { user: { uid: "owner-1" }, body: { name: "   " } };
  const res = makeRes();

  await createFarm(req, res);

  assert.equal(res.statusCode, 400);
});

test("createFarm — 409 when an active farm already has this name (case-insensitive)", async () => {
  queueResponses([{ rows: [{ farm_name: "Main Farm", status: "active" }] }]);
  const req = { user: { uid: "owner-1" }, body: { name: "main farm" } };
  const res = makeRes();

  await createFarm(req, res);

  assert.equal(res.statusCode, 409);
});

test("createFarm — ignores archived farms when checking for a duplicate name", async () => {
  queueResponses([
    { rows: [{ farm_name: "Main Farm", status: "archived" }] },
    { rows: [FARM_ROW] },
  ]);
  const req = { user: { uid: "owner-1" }, body: { name: "Main Farm" } };
  const res = makeRes();

  await createFarm(req, res);

  assert.equal(res.statusCode, 201);
});

test("createFarm — 201 and the created farm on success", async () => {
  queueResponses([{ rows: [] }, { rows: [FARM_ROW] }]);
  const req = { user: { uid: "owner-1" }, body: { name: "Main Farm" } };
  const res = makeRes();

  await createFarm(req, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.farm.name, "Main Farm");
  assert.equal(res.body.farm.status, "active");
});

test("updateFarm — 404 when the farm doesn't belong to the caller", async () => {
  queueResponses([{ rows: [{ ...FARM_ROW, owner_id: "owner-2" }] }]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" }, body: {} };
  const res = makeRes();

  await updateFarm(req, res);

  assert.equal(res.statusCode, 404);
});

test("updateFarm — 400 when name is set to an empty string", async () => {
  queueResponses([{ rows: [FARM_ROW] }]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" }, body: { name: "  " } };
  const res = makeRes();

  await updateFarm(req, res);

  assert.equal(res.statusCode, 400);
});

test("updateFarm — 200 and the updated farm on a plain field edit", async () => {
  queueResponses([{ rows: [FARM_ROW] }, { rows: [{ ...FARM_ROW, description: "Updated" }] }]);
  const req = {
    params: { id: "farm-1" },
    user: { uid: "owner-1" },
    body: { description: "Updated" },
  };
  const res = makeRes();

  await updateFarm(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.farm.description, "Updated");
});

test("updateFarm — 409 archiving the owner's only active farm", async () => {
  queueResponses([{ rows: [FARM_ROW] }, { rows: [] }]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" }, body: { status: "archived" } };
  const res = makeRes();

  await updateFarm(req, res);

  assert.equal(res.statusCode, 409);
});

test("updateFarm — archiving the selected farm reassigns users.farm_id to another active farm", async () => {
  const otherFarm = { id: "farm-2", created_at: new Date("2026-02-01T00:00:00.000Z") };
  queueResponses([
    { rows: [FARM_ROW] }, // existing farm
    { rows: [otherFarm] }, // active others
    { rows: [{ farm_id: "farm-1" }] }, // users.farm_id currently points at the farm being archived
    {}, // UPDATE users SET farm_id = farm-2
    { rows: [{ ...FARM_ROW, status: "archived" }] }, // final UPDATE farms RETURNING *
  ]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" }, body: { status: "archived" } };
  const res = makeRes();

  await updateFarm(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.farm.status, "archived");
});

test("backfillFarms — bootstraps via farmContext and returns an always-zero stamped count", async () => {
  const originalEnsureOwnerFarm = farmContext.ensureOwnerFarm;
  farmContext.ensureOwnerFarm = async () => ({ farms: [], currentFarmId: "farm-1" });
  try {
    queueResponses([{ rows: [FARM_ROW] }]); // SELECT active farms for oldest-lookup
    const req = { user: { uid: "owner-1" } };
    const res = makeRes();

    await backfillFarms(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.farmId, "farm-1");
    assert.deepEqual(res.body.stamped, { sows: 0, boars: 0, breedings: 0, tasks: 0, healthAssessments: 0 });
  } finally {
    farmContext.ensureOwnerFarm = originalEnsureOwnerFarm;
  }
});

test("deleteFarm — 404 when the farm doesn't belong to the caller", async () => {
  queueResponses([{ rows: [{ owner_id: "owner-2" }] }]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" } };
  const res = makeRes();

  await deleteFarm(req, res);

  assert.equal(res.statusCode, 404);
});

test("deleteFarm — 409 when PostgreSQL boars still reference the farm (checked first)", async () => {
  const calls = queueResponses([{ rows: [{ owner_id: "owner-1" }] }, { rows: [{ "?column?": 1 }] }]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" } };
  const res = makeRes();

  await deleteFarm(req, res);

  assert.equal(res.statusCode, 409);
  assert.match(calls[1].sql, /FROM boars WHERE farm_id/);
});

test("deleteFarm — 409 when a later table in the check (e.g. sows) still references the farm", async () => {
  queueResponses([
    { rows: [{ owner_id: "owner-1" }] },
    { rows: [] }, // boars — clear
    { rows: [{ "?column?": 1 }] }, // sows — still has records
  ]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" } };
  const res = makeRes();

  await deleteFarm(req, res);

  assert.equal(res.statusCode, 409);
});

test("deleteFarm — checks all five farm-scoped tables (boars, sows, breedings, tasks, health_assessments)", async () => {
  const calls = queueResponses([
    { rows: [{ owner_id: "owner-1" }] },
    { rows: [] }, // boars
    { rows: [] }, // sows
    { rows: [] }, // breedings
    { rows: [] }, // tasks
    { rows: [] }, // health_assessments
    {}, // DELETE FROM farms
    { rows: [{ farm_id: "farm-2" }] }, // users.farm_id does NOT match the deleted farm
  ]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" } };
  const res = makeRes();

  await deleteFarm(req, res);

  assert.equal(res.statusCode, 200);
  const checkedTables = calls.slice(1, 6).map((c) => c.sql);
  assert.ok(checkedTables.some((sql) => /FROM boars/.test(sql)));
  assert.ok(checkedTables.some((sql) => /FROM sows/.test(sql)));
  assert.ok(checkedTables.some((sql) => /FROM breedings/.test(sql)));
  assert.ok(checkedTables.some((sql) => /FROM tasks/.test(sql)));
  assert.ok(checkedTables.some((sql) => /FROM health_assessments/.test(sql)));
});

test("deleteFarm — reassigns users.farm_id when the deleted farm was the selected one", async () => {
  const otherFarm = { id: "farm-2", created_at: new Date("2026-02-01T00:00:00.000Z") };
  queueResponses([
    { rows: [{ owner_id: "owner-1" }] },
    { rows: [] }, // boars
    { rows: [] }, // sows
    { rows: [] }, // breedings
    { rows: [] }, // tasks
    { rows: [] }, // health_assessments
    {}, // DELETE FROM farms
    { rows: [{ farm_id: "farm-1" }] },
    { rows: [otherFarm] },
    {},
  ]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" } };
  const res = makeRes();

  await deleteFarm(req, res);

  assert.equal(res.statusCode, 200);
});

test("deleteFarm — 409 if the DELETE itself hits a foreign-key violation (race fallback)", async () => {
  queueResponses([
    { rows: [{ owner_id: "owner-1" }] },
    { rows: [] }, // boars
    { rows: [] }, // sows
    { rows: [] }, // breedings
    { rows: [] }, // tasks
    { rows: [] }, // health_assessments
    foreignKeyViolation(), // DELETE FROM farms races with a concurrent insert
  ]);
  const req = { params: { id: "farm-1" }, user: { uid: "owner-1" } };
  const res = makeRes();

  await deleteFarm(req, res);

  assert.equal(res.statusCode, 409);
});
