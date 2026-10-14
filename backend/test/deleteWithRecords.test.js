// "Delete with all records" — the Owner saw what would be erased and typed
// the code (?withRecords=true). Sow: she goes with everything of hers. Cycle:
// it goes with its farrowing, checks and care. Boar: his breedings stay on the
// sows and keep his number. Without the flag, the old protections stay.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { deleteSow, getSowDeleteImpact } = require("../src/controllers/sowController");
const { deleteBreeding } = require("../src/controllers/breedingController");
const { deleteBoar } = require("../src/controllers/boarController");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };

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

/** Stubs pool.query and a transaction client with one `answer(sql, params)`;
 *  returns every SQL run (pool and transaction) in order. */
function stub(answer) {
  const calls = [];
  const run = async (sql, params) => {
    calls.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
    return (await answer(sql.replace(/\s+/g, " ").trim(), params)) ?? { rows: [] };
  };
  pool.query = run;
  pool.connect = async () => ({ query: run, release: () => {} });
  return calls;
}

const sqls = (calls) => calls.map((c) => c.sql);

// ── Sow ────────────────────────────────────────────────────────────────

test("deleteSow ?withRecords=true — erases her and all her records in one transaction", async () => {
  const calls = stub((sql) =>
    sql.startsWith("SELECT farm_id, owner_id FROM sows") ? { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] } : null
  );
  const res = makeRes();
  await deleteSow({ ...REQ, params: { id: "s1" }, query: { withRecords: "true" } }, res);

  assert.equal(res.statusCode, 200);
  const run = sqls(calls);
  assert.ok(run.includes("BEGIN") && run.includes("COMMIT"));
  for (const table of ["tasks", "health_assessment_activities", "health_assessments", "vaccination_records", "pregnancy_checks", "breedings"]) {
    assert.ok(run.some((s) => s.startsWith(`DELETE FROM ${table} WHERE sow_id = $1`)), table);
  }
  // Her records first, then her.
  assert.equal(run.indexOf("DELETE FROM sows WHERE id = $1"), run.indexOf("COMMIT") - 1);
});

test("deleteSow ?withRecords=true — another farm's sow: 404, nothing deleted", async () => {
  const calls = stub((sql) =>
    sql.startsWith("SELECT farm_id, owner_id FROM sows") ? { rows: [{ farm_id: "farm-2", owner_id: "owner-1" }] } : null
  );
  const res = makeRes();
  await deleteSow({ ...REQ, params: { id: "s1" }, query: { withRecords: "true" } }, res);
  assert.equal(res.statusCode, 404);
  assert.ok(!sqls(calls).some((s) => s.startsWith("DELETE")));
});

test("deleteSow without the flag — a sow with breedings is still protected (409)", async () => {
  const calls = stub((sql) => {
    if (sql.startsWith("SELECT farm_id, owner_id FROM sows")) return { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] };
    if (sql.startsWith("SELECT 1 FROM breedings")) return { rows: [{ "?column?": 1 }] };
    return null;
  });
  const res = makeRes();
  await deleteSow({ ...REQ, params: { id: "s1" }, query: {} }, res);
  assert.equal(res.statusCode, 409);
  assert.ok(!sqls(calls).some((s) => s.startsWith("DELETE")));
});

test("getSowDeleteImpact — the counts shown in the warning", async () => {
  stub((sql) => {
    if (sql.startsWith("SELECT farm_id, owner_id FROM sows")) return { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] };
    return {
      rows: [{ breedings: 10, farrowings: 9, health_checks: 4, care_records: 12, heat_checks: 3, open_tasks: 2 }],
    };
  });
  const res = makeRes();
  await getSowDeleteImpact({ ...REQ, params: { id: "s1" } }, res);
  assert.deepEqual(res.body.impact, {
    breedings: 10,
    farrowings: 9,
    healthChecks: 4,
    careRecords: 12,
    heatChecks: 3,
    openTasks: 2,
  });
});

// ── Cycle ──────────────────────────────────────────────────────────────

const cycleRow = (over = {}) => ({
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  sow_number: "BELLA",
  pregnancy_status: "confirmed",
  completed: true,
  breeding_date: "2026-09-07",
  ...over,
});

function cycleStub(row, { later = false, otherActive = false } = {}) {
  return stub((sql) => {
    if (sql.startsWith("SELECT farm_id, owner_id, sow_id")) return { rows: [row] };
    if (sql.includes("AND NOT completed LIMIT 1")) return { rows: otherActive ? [{ "?column?": 1 }] : [] };
    if (sql.includes("breeding_date >= $3::date")) return { rows: later ? [{ "?column?": 1 }] : [] };
    return null;
  });
}

test("deleteBreeding ?withRecords=true — an older farrowed cycle goes with its records; her stage is untouched", async () => {
  const calls = cycleStub(cycleRow(), { later: true });
  const res = makeRes();
  await deleteBreeding({ ...REQ, params: { id: "b9" }, query: { withRecords: "true" } }, res);

  assert.equal(res.statusCode, 200);
  const run = sqls(calls);
  assert.ok(run.some((s) => s.startsWith("DELETE FROM health_assessments WHERE breeding_id = $1")));
  assert.ok(run.some((s) => s.startsWith("DELETE FROM vaccination_records WHERE breeding_id = $1")));
  assert.ok(run.some((s) => s.startsWith("DELETE FROM pregnancy_checks WHERE breeding_id = $1")));
  assert.ok(run.some((s) => s.startsWith("DELETE FROM breedings WHERE id = $1")));
  assert.ok(!run.some((s) => s.startsWith("UPDATE sows SET status")), "older cycle: stage unchanged");
  assert.ok(!run.some((s) => s.includes("action = 'heat_check'")), "older cycle: no open heat checks to clear");
});

test("deleteBreeding ?withRecords=true — her latest farrowed cycle: she is Open again", async () => {
  const calls = cycleStub(cycleRow(), { later: false });
  const res = makeRes();
  await deleteBreeding({ ...REQ, params: { id: "b10" }, query: { withRecords: "true" } }, res);
  assert.equal(res.statusCode, 200);
  const status = calls.find((c) => c.sql.startsWith("UPDATE sows SET status"));
  assert.equal(status.params[0], "Open");
});

test("deleteBreeding ?withRecords=true — her current pregnancy: its open heat-check tasks go too", async () => {
  const calls = cycleStub(cycleRow({ completed: false, pregnancy_status: "pending" }));
  const res = makeRes();
  await deleteBreeding({ ...REQ, params: { id: "b11" }, query: { withRecords: "true" } }, res);
  assert.equal(res.statusCode, 200);
  assert.ok(sqls(calls).some((s) => s.includes("action = 'heat_check' AND NOT completed")));
});

test("deleteBreeding without the flag — health records still block it (409)", async () => {
  const calls = stub((sql) => {
    if (sql.startsWith("SELECT farm_id, owner_id, sow_id")) return { rows: [cycleRow({ completed: false })] };
    if (sql.startsWith("SELECT 1 FROM health_assessments")) return { rows: [{ "?column?": 1 }] };
    return null;
  });
  const res = makeRes();
  await deleteBreeding({ ...REQ, params: { id: "b1" }, query: {} }, res);
  assert.equal(res.statusCode, 409);
  assert.ok(!sqls(calls).some((s) => s.startsWith("DELETE")));
});

// ── Boar ───────────────────────────────────────────────────────────────

test("deleteBoar ?withRecords=true — his breedings keep his number; then he is deleted", async () => {
  const calls = stub((sql) => {
    if (sql.startsWith("SELECT 1 FROM breedings")) return { rows: [{ "?column?": 1 }] };
    if (sql.startsWith("SELECT boar_number FROM boars")) return { rows: [{ boar_number: "DUROC-1" }] };
    return null;
  });
  const res = makeRes();
  await deleteBoar({ ...REQ, params: { id: "bo1" }, query: { withRecords: "true" } }, res);

  assert.equal(res.statusCode, 200);
  const update = calls.find((c) => c.sql.startsWith("UPDATE breedings SET breeding_attempts"));
  assert.deepEqual(update.params, ["bo1", "DUROC-1", "farm-1"]);
  const run = sqls(calls);
  assert.ok(run.indexOf("DELETE FROM boars WHERE id = $1") > run.indexOf(update.sql));
  assert.ok(run.includes("COMMIT"));
});
