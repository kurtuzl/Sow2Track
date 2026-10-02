// Farm bootstrap (PostgreSQL) unit tests. resolveInitialFarmName and
// serializeFarm are pure and tested directly. ensureOwnerFarm/getFarmById now
// run against PostgreSQL (previously Firestore, previously untestable here) —
// pool.connect()/pool.query are stubbed; no real database connection is made.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { db } = require("../src/config/firebase");
const {
  resolveInitialFarmName,
  serializeFarm,
  getFarmById,
  ensureOwnerFarm,
} = require("../src/utils/farmContext");

// Stubs pool.connect() to return a fake client whose .query() consumes a
// response queue in call order (BEGIN, the advisory lock, every SELECT/
// INSERT/UPDATE, COMMIT/ROLLBACK). Returns the recorded {sql, params} calls
// for assertions.
function mockTransaction(clientResponses) {
  let i = 0;
  const calls = [];
  const client = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      const next = clientResponses[i++];
      if (next instanceof Error) throw next;
      return next ?? {};
    },
    release: () => {},
  };
  pool.connect = async () => client;
  return calls;
}

// db.collection(name).where(...).get() -> { docs: [] } (no pre-existing
// records to stamp). Returns a function reporting whether it was invoked, so
// a test can assert backfillOwnerRecords did/didn't run.
function mockFirestoreEmpty() {
  let called = false;
  db.collection = () => {
    called = true;
    return { where: () => ({ get: async () => ({ docs: [] }) }) };
  };
  return () => called;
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

test("resolveInitialFarmName — uses the supplied farm name when present", () => {
  assert.equal(resolveInitialFarmName("Kurt's Pig Farm"), "Kurt's Pig Farm");
});

test("resolveInitialFarmName — trims surrounding whitespace", () => {
  assert.equal(resolveInitialFarmName("  Green Valley Farm  "), "Green Valley Farm");
});

test("resolveInitialFarmName — falls back to \"Main Farm\" when missing", () => {
  assert.equal(resolveInitialFarmName(undefined), "Main Farm");
  assert.equal(resolveInitialFarmName(null), "Main Farm");
});

test("resolveInitialFarmName — falls back to \"Main Farm\" for an empty string", () => {
  assert.equal(resolveInitialFarmName(""), "Main Farm");
});

test("resolveInitialFarmName — falls back to \"Main Farm\" for a whitespace-only string", () => {
  assert.equal(resolveInitialFarmName("   "), "Main Farm");
});

test("resolveInitialFarmName — falls back to \"Main Farm\" for a non-string value", () => {
  assert.equal(resolveInitialFarmName(42), "Main Farm");
  assert.equal(resolveInitialFarmName({}), "Main Farm");
});

test("serializeFarm — maps a PostgreSQL row to the client farm shape", () => {
  assert.deepEqual(serializeFarm(FARM_ROW), {
    id: "farm-1",
    name: "Main Farm",
    location: "",
    contactNumber: "",
    description: "",
    status: "active",
    archived: false,
    ownerId: "owner-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  });
});

test("serializeFarm — archived status/flag only for an exact \"archived\" value", () => {
  assert.equal(serializeFarm({ ...FARM_ROW, status: "archived" }).status, "archived");
  assert.equal(serializeFarm({ ...FARM_ROW, status: "archived" }).archived, true);
  assert.equal(serializeFarm({ ...FARM_ROW, status: "something-else" }).status, "active");
});

test("getFarmById — returns the row when found", async () => {
  pool.query = async (sql, params) => {
    assert.match(sql, /SELECT \* FROM farms WHERE id = \$1/);
    assert.deepEqual(params, ["farm-1"]);
    return { rows: [FARM_ROW] };
  };
  assert.equal((await getFarmById("farm-1")).id, "farm-1");
});

test("getFarmById — returns null when not found", async () => {
  pool.query = async () => ({ rows: [] });
  assert.equal(await getFarmById("missing"), null);
});

test("ensureOwnerFarm — creates a default farm (with the owner's pendingFarmName) when none exist", async () => {
  const calls = mockTransaction([
    {}, // BEGIN
    {}, // advisory lock
    { rows: [] }, // SELECT farms WHERE owner_id
    { rows: [{ pending_farm_name: "Kurt's Farm" }] }, // SELECT users.pending_farm_name
    { rows: [{ ...FARM_ROW, farm_name: "Kurt's Farm" }] }, // INSERT farms RETURNING *
    {}, // UPDATE users SET farm_id
    {}, // COMMIT
  ]);
  const backfillCalled = mockFirestoreEmpty();
  let markerUpdateParams = null;
  pool.query = async (sql, params) => {
    markerUpdateParams = params;
    return {};
  };

  const result = await ensureOwnerFarm("owner-1");

  assert.equal(result.currentFarmId, "farm-1");
  assert.equal(result.farms.length, 1);
  assert.equal(result.farms[0].name, "Kurt's Farm");
  assert.deepEqual(calls[4].params, ["owner-1", "Kurt's Farm"]); // INSERT used the resolved name
  assert.equal(backfillCalled(), true); // one-time backfill ran for the brand-new farm
  assert.deepEqual(markerUpdateParams, ["farm-1", "owner-1"]); // migrated_farm_id marked AFTER backfill
});

test("ensureOwnerFarm — falls back to \"Main Farm\" when the owner never set a pendingFarmName", async () => {
  const calls = mockTransaction([
    {},
    {},
    { rows: [] },
    { rows: [{ pending_farm_name: null }] },
    { rows: [FARM_ROW] },
    {},
    {},
  ]);
  mockFirestoreEmpty();
  pool.query = async () => ({});

  await ensureOwnerFarm("owner-1");

  assert.deepEqual(calls[4].params, ["owner-1", "Main Farm"]);
});

test("ensureOwnerFarm — leaves an already-valid, already-migrated selection untouched (no backfill)", async () => {
  mockTransaction([
    {}, // BEGIN
    {}, // advisory lock
    { rows: [FARM_ROW] }, // SELECT farms — one active farm
    { rows: [{ farm_id: "farm-1", migrated_farm_id: "farm-1" }] }, // SELECT users
    {}, // COMMIT
  ]);
  const backfillCalled = mockFirestoreEmpty();

  const result = await ensureOwnerFarm("owner-1");

  assert.equal(result.currentFarmId, "farm-1");
  assert.equal(backfillCalled(), false);
});

test("ensureOwnerFarm — reassigns currentFarmId to the newest active farm and runs a pending backfill", async () => {
  const farm1 = { ...FARM_ROW, id: "farm-1", created_at: new Date("2026-01-01T00:00:00.000Z") };
  const farm2 = { ...FARM_ROW, id: "farm-2", created_at: new Date("2026-02-01T00:00:00.000Z") };
  mockTransaction([
    {}, // BEGIN
    {}, // advisory lock
    { rows: [farm1, farm2] }, // SELECT farms
    { rows: [{ farm_id: "farm-old", migrated_farm_id: null }] }, // selected farm no longer exists/active
    {}, // UPDATE users SET farm_id = farm-2 (newest)
    {}, // COMMIT
  ]);
  const backfillCalled = mockFirestoreEmpty();
  let markerUpdateParams = null;
  pool.query = async (sql, params) => {
    markerUpdateParams = params;
    return {};
  };

  const result = await ensureOwnerFarm("owner-1");

  assert.equal(result.currentFarmId, "farm-2");
  assert.equal(backfillCalled(), true);
  assert.deepEqual(markerUpdateParams, ["farm-1", "owner-1"]); // oldest active farm, not the newly-selected one
});

test("ensureOwnerFarm — rolls back and rethrows on a database error", async () => {
  const calls = mockTransaction([
    {}, // BEGIN
    {}, // advisory lock
    new Error("connection reset"), // SELECT farms fails
  ]);

  await assert.rejects(() => ensureOwnerFarm("owner-1"), /connection reset/);
  assert.equal(calls[calls.length - 1].sql, "ROLLBACK");
});
