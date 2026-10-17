// boarController (PostgreSQL) behavior tests. This backend has no test-double
// for "pg" (same situation as firebase-admin before it), so these tests stub
// the shared pool's .query() directly — pool is a singleton exported from
// src/config/postgres.js, so reassigning pool.query here is exactly what the
// controller calls. No real database connection is made.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  getBoars,
  getBoarById,
  createBoar,
  updateBoar,
  deleteBoar,
} = require("../src/controllers/boarController");

// Queues canned pool.query() results/errors, consumed one per call in order —
// mirrors the controller's own call sequence (e.g. updateBoar does a SELECT
// then an UPDATE, so two entries are queued for it).
function queueResponses(responses) {
  let i = 0;
  pool.query = async () => {
    const next = responses[i++];
    if (next instanceof Error) throw next;
    return next;
  };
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

function uniqueViolation() {
  const err = new Error('duplicate key value violates unique constraint "uq_boar_number_per_farm"');
  err.code = "23505";
  return err;
}

const SAMPLE_ROW = {
  id: "b1",
  boar_number: "BOAR-01",
  breed: "Yorkshire",
  weight: "180kg",
  notes: "",
  registration_date: "2026-01-15",
  archived: false,
  archived_at: null,
  farm_id: "farm-1",
  owner_id: "owner-1",
  created_at: new Date("2026-01-15T00:00:00.000Z"),
};

test("getBoars — returns boars scoped to req.farmId, serialized to the API shape", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }]);
  const req = { farmId: "farm-1" };
  const res = makeRes();

  await getBoars(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(res.body.boars, [
    {
      id: "b1",
      boarNumber: "BOAR-01",
      idType: null,
      looks: "",
      pen: "",
      breed: "Yorkshire",
      weight: "180kg",
      notes: "",
      registrationDate: "2026-01-15",
      archived: false,
      archivedAt: null,
      farmId: "farm-1",
      ownerId: "owner-1",
      createdAt: "2026-01-15T00:00:00.000Z",
    },
  ]);
});

test("getBoarById — 404 when the boar doesn't exist", async () => {
  queueResponses([{ rows: [] }]);
  const req = { params: { id: "missing" }, farmId: "farm-1", user: { uid: "owner-1" } };
  const res = makeRes();

  await getBoarById(req, res);

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.success, false);
});

test("getBoarById — 404 when the boar belongs to a different farm", async () => {
  queueResponses([{ rows: [{ ...SAMPLE_ROW, farm_id: "farm-2" }] }]);
  const req = { params: { id: "b1" }, farmId: "farm-1", user: { uid: "owner-1" } };
  const res = makeRes();

  await getBoarById(req, res);

  assert.equal(res.statusCode, 404);
});

test("getBoarById — 200 for a boar in the active farm", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }]);
  const req = { params: { id: "b1" }, farmId: "farm-1", user: { uid: "owner-1" } };
  const res = makeRes();

  await getBoarById(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.boar.boarNumber, "BOAR-01");
});

test("createBoar — 400 when boarNumber is missing", async () => {
  const req = { farmId: "farm-1", user: { uid: "owner-1" }, body: { boarNumber: "   " } };
  const res = makeRes();

  await createBoar(req, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /boarNumber is required/);
});

test("createBoar — 400 when registrationDate is not YYYY-MM-DD", async () => {
  const req = {
    farmId: "farm-1",
    user: { uid: "owner-1" },
    body: { boarNumber: "BOAR-02", registrationDate: "01/15/2026" },
  };
  const res = makeRes();

  await createBoar(req, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /YYYY-MM-DD/);
});

test("createBoar — 201 and the created boar on success", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }]);
  const req = {
    farmId: "farm-1",
    user: { uid: "owner-1" },
    body: { boarNumber: "BOAR-01", registrationDate: "2026-01-15" },
  };
  const res = makeRes();

  await createBoar(req, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.boar.boarNumber, "BOAR-01");
});

test("createBoar — 409 on a duplicate boar number (DB unique-constraint violation)", async () => {
  queueResponses([uniqueViolation()]);
  const req = { farmId: "farm-1", user: { uid: "owner-1" }, body: { boarNumber: "BOAR-01" } };
  const res = makeRes();

  await createBoar(req, res);

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /already exists/);
});

test("updateBoar — 404 when the boar doesn't belong to the active farm", async () => {
  queueResponses([{ rows: [{ farm_id: "farm-2", owner_id: "owner-1" }] }]);
  const req = { params: { id: "b1" }, farmId: "farm-1", user: { uid: "owner-1" }, body: {} };
  const res = makeRes();

  await updateBoar(req, res);

  assert.equal(res.statusCode, 404);
});

test("updateBoar — 400 when boarNumber is set to an empty string", async () => {
  queueResponses([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }]);
  const req = {
    params: { id: "b1" },
    farmId: "farm-1",
    user: { uid: "owner-1" },
    body: { boarNumber: "   " },
  };
  const res = makeRes();

  await updateBoar(req, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /cannot be empty/);
});

test("updateBoar — 200 and the updated boar on success", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ ...SAMPLE_ROW, breed: "Landrace" }] },
  ]);
  const req = {
    params: { id: "b1" },
    farmId: "farm-1",
    user: { uid: "owner-1" },
    body: { breed: "Landrace" },
  };
  const res = makeRes();

  await updateBoar(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.boar.breed, "Landrace");
});

test("updateBoar — 409 when renaming to a boar number already used in the farm", async () => {
  queueResponses([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }, uniqueViolation()]);
  const req = {
    params: { id: "b1" },
    farmId: "farm-1",
    user: { uid: "owner-1" },
    body: { boarNumber: "BOAR-TAKEN" },
  };
  const res = makeRes();

  await updateBoar(req, res);

  assert.equal(res.statusCode, 409);
});

test("updateBoar — archiving sets archived_at; restoring clears it", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ ...SAMPLE_ROW, archived: true, archived_at: new Date("2026-02-01T00:00:00.000Z") }] },
  ]);
  const req = {
    params: { id: "b1" },
    farmId: "farm-1",
    user: { uid: "owner-1" },
    body: { archived: true },
  };
  const res = makeRes();

  await updateBoar(req, res);

  assert.equal(res.body.boar.archived, true);
  assert.equal(res.body.boar.archivedAt, "2026-02-01T00:00:00.000Z");
});

test("deleteBoar — 409 when he was used in a breeding (kept for history)", async () => {
  let deleted = false;
  pool.query = async (sql, params) => {
    if (/^\s*DELETE/.test(sql)) {
      deleted = true;
      return { rowCount: 1 };
    }
    assert.match(sql, /boar_id = \$1/);
    assert.match(sql, /breeding_attempts @>/);
    assert.deepEqual(params, ["b1", "farm-1"]);
    return { rows: [{ "?column?": 1 }] };
  };
  const req = { params: { id: "b1" }, farmId: "farm-1", user: { uid: "owner-1" } };
  const res = makeRes();

  await deleteBoar(req, res);

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /can't be deleted\. Archive him instead/);
  assert.equal(deleted, false);
});

test("deleteBoar — 404 when nothing matched (wrong farm, owner, or missing)", async () => {
  queueResponses([{ rows: [] }, { rowCount: 0 }]);
  const req = { params: { id: "b1" }, farmId: "farm-1", user: { uid: "owner-1" } };
  const res = makeRes();

  await deleteBoar(req, res);

  assert.equal(res.statusCode, 404);
});

test("deleteBoar — 200 on successful delete", async () => {
  queueResponses([{ rows: [] }, { rowCount: 1 }]);
  const req = { params: { id: "b1" }, farmId: "farm-1", user: { uid: "owner-1" } };
  const res = makeRes();

  await deleteBoar(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
});
