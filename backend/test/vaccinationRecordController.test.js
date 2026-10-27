// vaccinationRecordController (PostgreSQL) behavior tests. Same stubbing
// approach as healthAssessmentController.test.js: pool.query is a response
// queue consumed in call order. No real database connection is made.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  listRecords,
  getMyRecords,
  createRecord,
  createMyRecord,
  updateRecord,
  updateMyRecord,
  completeRecord,
  completeMyRecord,
  undoRecord,
  undoMyRecord,
  deleteRecord,
  deleteMyRecord,
  parseCreateBody,
  serializeRecord,
  lifecycle,
} = require("../src/controllers/vaccinationRecordController");

// Lifecycle rules (utils/vaccinationRules.js) read the sow's breedings. By
// default sow s1 is IN GESTATION on breeding b1 (expected farrowing
// 2026-04-15, so the "2w-bf" window is 2026-04-01..04-04) — every
// pre-existing scenario below is a writable, current-cycle record.
// Lifecycle-specific cases live in vaccinationLifecycle.test.js.
const GESTATION_B1 = {
  id: "b1",
  breeding_date: "2025-12-22",
  expected_farrowing_date: "2026-04-15",
  farrowing_date: null,
  pregnancy_status: "confirmed",
  completed: false,
};
lifecycle.loadSowBreedings = async () => [GESTATION_B1];

// Planned dates must be today or later, so "valid plan" cases use a cycle
// due 30 days from today (PH time); its "2w-bf" window opens at +16.
const { manilaToday } = require("../src/utils/gestation");
const { addDays } = require("../src/utils/vaccinationRules");
const FUTURE_EFD = addDays(manilaToday(), 30);
const FUTURE_2W_BF = addDays(FUTURE_EFD, -14);
async function withFutureCycle(fn) {
  const saved = lifecycle.loadSowBreedings;
  lifecycle.loadSowBreedings = async () => [{ ...GESTATION_B1, expected_farrowing_date: FUTURE_EFD }];
  try {
    await fn();
  } finally {
    lifecycle.loadSowBreedings = saved;
  }
}

const REQ = { farmId: "farm-1", user: { uid: "owner-1" }, userProfile: { displayName: "Kurt", role: "Owner" } };

function queuePool(responses) {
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
    },
  };
}

const BREEDING_ROW = {
  id: "b1",
  sow_id: "s1",
  farm_id: "farm-1",
  owner_id: "owner-1",
};

const RECORD_ROW = {
  id: "v1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  breeding_id: "b1",
  type: "sow",
  name: "PRRS Vaccine",
  category: "vaccine",
  notes: "",
  timing_key: "2w-bf",
  scheduled_date: "2026-04-01",
  completed: false,
  completed_date: null,
  completed_by: null,
  completion_notes: null,
  is_ad_hoc: false,
  created_at: new Date("2026-03-01T00:00:00.000Z"),
  updated_at: new Date("2026-03-01T00:00:00.000Z"),
};

// ── Pure helpers ─────────────────────────────────────────────────────────

test("parseCreateBody — rejects a missing/invalid type", () => {
  const result = parseCreateBody({ sowId: "s1", breedingId: "b1", type: "litter", category: "vaccine", name: "X" });
  assert.match(result.error, /type must be one of/);
});

test("parseCreateBody — rejects a missing/invalid category", () => {
  const result = parseCreateBody({ sowId: "s1", breedingId: "b1", type: "sow", category: "dewormer", name: "X" });
  assert.match(result.error, /category must be one of/);
});

test("parseCreateBody — rejects an empty name", () => {
  const result = parseCreateBody({ sowId: "s1", breedingId: "b1", type: "sow", category: "vaccine", name: "   " });
  assert.match(result.error, /name is required/);
});

test("parseCreateBody — rejects a malformed scheduledDate", () => {
  const result = parseCreateBody({
    sowId: "s1",
    breedingId: "b1",
    type: "sow",
    category: "vaccine",
    name: "PRRS",
    scheduledDate: "04/01/2026",
  });
  assert.match(result.error, /scheduledDate must be/);
});

test("parseCreateBody — ad-hoc record requires a valid completedDate", () => {
  const result = parseCreateBody({
    sowId: "s1",
    breedingId: "b1",
    type: "sow",
    category: "medication",
    name: "Iron Injection",
    isAdHoc: true,
  });
  assert.match(result.error, /completedDate is required/);
});

test("parseCreateBody — a valid scheduled (non-ad-hoc) record parses with completed=false", () => {
  const result = parseCreateBody({
    sowId: "s1",
    breedingId: "b1",
    type: "sow",
    category: "vaccine",
    name: "PRRS Vaccine",
    timingKey: "2w-bf",
    scheduledDate: "2026-04-01",
  });
  assert.deepEqual(result.value, {
    type: "sow",
    name: "PRRS Vaccine",
    category: "vaccine",
    notes: "",
    timingKey: "2w-bf",
    scheduledDate: "2026-04-01",
    completed: false,
    completedDate: null,
    completedBy: null,
    completionNotes: null,
    isAdHoc: false,
  });
});

test("parseCreateBody — a valid ad-hoc record parses as already completed", () => {
  const result = parseCreateBody({
    sowId: "s1",
    breedingId: "b1",
    type: "piglet",
    category: "practice",
    name: "Tail Docking",
    isAdHoc: true,
    completedDate: "2026-03-15",
    completedBy: "Kurt",
  });
  assert.equal(result.value.completed, true);
  assert.equal(result.value.scheduledDate, null);
  assert.equal(result.value.completedDate, "2026-03-15");
  assert.equal(result.value.completedBy, "Kurt");
});

test("serializeRecord — maps snake_case columns to the camelCase API shape", () => {
  assert.deepEqual(serializeRecord(RECORD_ROW), {
    id: "v1",
    farmId: "farm-1",
    ownerId: "owner-1",
    sowId: "s1",
    breedingId: "b1",
    type: "sow",
    name: "PRRS Vaccine",
    category: "vaccine",
    notes: "",
    timingKey: "2w-bf",
    scheduledDate: "2026-04-01",
    completed: false,
    completedDate: null,
    completedBy: null,
    completionNotes: null,
    isAdHoc: false,
    notNeededReason: null,
    createdByUid: null,
    completedByUid: null,
    createdByCaretakerName: null,
    createdAt: "2026-03-01T00:00:00.000Z",
    updatedAt: "2026-03-01T00:00:00.000Z",
    task: null,
  });
  // A plan with a caretaker task says who it's assigned to.
  const withTask = serializeRecord({
    ...RECORD_ROW,
    linked_task: { id: "t1", assigned_to: "c1", assignee_name: "Kurtaker", completed: false, due_date: "2026-04-01", title: "Give PRRS" },
  });
  assert.deepEqual(withTask.task, {
    id: "t1",
    assignedTo: "c1",
    assigneeName: "Kurtaker",
    completed: false,
    dueDate: "2026-04-01",
    title: "Give PRRS",
  });
});

// ── listRecords / getMyRecords ──────────────────────────────────────────

test("listRecords — 200 with records scoped to the active farm", async () => {
  queuePool([{ rows: [RECORD_ROW] }]);
  const res = makeRes();
  await listRecords(REQ, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.records.length, 1);
  assert.equal(res.body.records[0].id, "v1");
});

test("listRecords — 500 on database failure", async () => {
  queuePool([new Error("boom")]);
  const res = makeRes();
  await listRecords(REQ, res);
  assert.equal(res.statusCode, 500);
});

test("getMyRecords — 404 when no active caretaker relationship", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await getMyRecords({ user: { uid: "cg-1" } }, res);
  assert.equal(res.statusCode, 404);
});

test("getMyRecords — 200 with records for the caller's assigned sows", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [RECORD_ROW] },
  ]);
  const res = makeRes();
  await getMyRecords({ user: { uid: "cg-1" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.records.length, 1);
});

// ── createRecord (Owner) ─────────────────────────────────────────────────

test("createRecord — 400 when breedingId is missing", async () => {
  const res = makeRes();
  await createRecord({ ...REQ, body: { type: "sow", category: "vaccine", name: "PRRS" } }, res);
  assert.equal(res.statusCode, 400);
});

test("createRecord — 404 when the breeding is not found / wrong farm", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await createRecord({ ...REQ, body: { breedingId: "nope", type: "sow", category: "vaccine", name: "PRRS" } }, res);
  assert.equal(res.statusCode, 404);
});

test("createRecord — 400 when sowId is supplied but doesn't match the breeding", async () => {
  queuePool([{ rows: [BREEDING_ROW] }]);
  const res = makeRes();
  await createRecord(
    { ...REQ, body: { breedingId: "b1", sowId: "someone-else", type: "sow", category: "vaccine", name: "PRRS" } },
    res
  );
  assert.equal(res.statusCode, 400);
});

test("createRecord — 400 on an invalid category", async () => {
  queuePool([{ rows: [BREEDING_ROW] }]);
  const res = makeRes();
  await createRecord({ ...REQ, body: { breedingId: "b1", type: "sow", category: "dewormer", name: "PRRS" } }, res);
  assert.equal(res.statusCode, 400);
});

test("createRecord — 201 on a valid scheduled record, farm/owner inherited from the breeding", async () => {
  const calls = queuePool([{ rows: [BREEDING_ROW] }, { rows: [RECORD_ROW] }]);
  const res = makeRes();
  await withFutureCycle(() =>
    createRecord(
      {
        ...REQ,
        body: {
          breedingId: "b1",
          type: "sow",
          category: "vaccine",
          name: "PRRS Vaccine",
          timingKey: "2w-bf",
          scheduledDate: FUTURE_2W_BF,
        },
      },
      res
    )
  );
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.record.id, "v1");
  const insertCall = calls.find((c) => /INSERT INTO vaccination_records/.test(c.sql));
  assert.equal(insertCall.params[0], "farm-1"); // farm_id
  assert.equal(insertCall.params[1], "owner-1"); // owner_id
  assert.equal(insertCall.params[2], "s1"); // sow_id (derived from the breeding)
  assert.equal(insertCall.params[3], "b1"); // breeding_id
});

// ── breeding_id nullability (chk_vax_breeding_required_for_piglet) ───────
// Five cases required after making breeding_id nullable for sow-type
// records only: (1) sow + no breedingId succeeds, (2) sow + valid
// breedingId succeeds [already covered above], (3) piglet + no breedingId
// is rejected, (4) an invalid/nonexistent breedingId is still rejected,
// (5) a cross-farm breedingId is rejected.

test("parseCreateBody — a sow-type record with no breedingId is valid (pure rule check)", () => {
  const result = parseCreateBody({
    type: "sow",
    category: "practice",
    name: "Deworming",
    scheduledDate: "2026-05-01",
  });
  assert.equal(result.error, undefined);
  assert.equal(result.value.type, "sow");
});

test("parseCreateBody — a piglet-type record with no breedingId is rejected (pure rule check)", () => {
  const result = parseCreateBody({ type: "piglet", category: "vaccine", name: "Iron Injection" });
  assert.match(result.error, /breedingId is required for piglet records/);
});

// A record with no breeding cycle belongs to no gestation/lactation, so it is
// view-only under the lifecycle rules: creating one is now refused (409).
test("createRecord — 1) sow-type, no breedingId, valid sowId — 409 view-only (no current cycle), no INSERT", async () => {
  const calls = queuePool([
    { rows: [{ id: "s1", farm_id: "farm-1", owner_id: "owner-1" }] }, // sow lookup
    { rows: [{ ...RECORD_ROW, breeding_id: null, timing_key: null, scheduled_date: "2026-05-01" }] },
  ]);
  const res = makeRes();
  await createRecord(
    {
      ...REQ,
      body: { sowId: "s1", type: "sow", category: "practice", name: "Deworming", scheduledDate: "2026-05-01" },
    },
    res
  );
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /view-only/);
  assert.equal(calls.some((c) => /INSERT INTO vaccination_records/.test(c.sql)), false);
});

test("createRecord — 2) sow-type, WITH a valid breedingId — still 201 (unchanged path)", async () => {
  const calls = queuePool([{ rows: [BREEDING_ROW] }, { rows: [RECORD_ROW] }]);
  const res = makeRes();
  await createRecord(
    { ...REQ, body: { breedingId: "b1", type: "sow", category: "vaccine", name: "PRRS Vaccine" } },
    res
  );
  assert.equal(res.statusCode, 201);
  const insertCall = calls.find((c) => /INSERT INTO vaccination_records/.test(c.sql));
  assert.equal(insertCall.params[3], "b1"); // breeding_id
});

test("createRecord — 3) piglet-type with no breedingId is rejected (400)", async () => {
  queuePool([{ rows: [{ id: "s1", farm_id: "farm-1", owner_id: "owner-1" }] }]); // sow lookup still runs first
  const res = makeRes();
  await createRecord(
    { ...REQ, body: { sowId: "s1", type: "piglet", category: "vaccine", name: "Iron Injection" } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /breedingId is required for piglet records/);
});

test("createRecord — 3b) piglet-type with neither breedingId nor sowId is rejected (400, no DB call)", async () => {
  const calls = queuePool([]);
  const res = makeRes();
  await createRecord({ ...REQ, body: { type: "piglet", category: "vaccine", name: "Iron Injection" } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.length, 0);
});

test("createRecord — 4) an invalid/nonexistent breedingId is rejected (404)", async () => {
  queuePool([{ rows: [] }]); // breeding lookup finds nothing
  const res = makeRes();
  await createRecord(
    { ...REQ, body: { breedingId: "does-not-exist", type: "sow", category: "vaccine", name: "PRRS" } },
    res
  );
  assert.equal(res.statusCode, 404);
});

test("createRecord — 5) a cross-farm breedingId is rejected (404)", async () => {
  queuePool([{ rows: [{ ...BREEDING_ROW, farm_id: "farm-OTHER", owner_id: "owner-OTHER" }] }]);
  const res = makeRes();
  await createRecord(
    { ...REQ, body: { breedingId: "b1", type: "sow", category: "vaccine", name: "PRRS" } },
    res
  );
  assert.equal(res.statusCode, 404);
});

test("createRecord — 400 when neither breedingId nor sowId is given", async () => {
  const res = makeRes();
  await createRecord({ ...REQ, body: { type: "sow", category: "vaccine", name: "PRRS" } }, res);
  assert.equal(res.statusCode, 400);
});

test("createRecord — 404 when the sow for a breedingId-less record is not found / wrong farm", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await createRecord(
    { ...REQ, body: { sowId: "does-not-exist", type: "sow", category: "vaccine", name: "PRRS" } },
    res
  );
  assert.equal(res.statusCode, 404);
});

// ── createMyRecord (Caretaker) ───────────────────────────────────────────

test("createMyRecord — 404 when the sow isn't currently assigned to the caller", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [BREEDING_ROW] },
    { rows: [{ id: "s1", farm_id: "farm-2", archived: false }] },
  ]);
  const res = makeRes();
  await createMyRecord(
    { user: { uid: "cg-1" }, body: { breedingId: "b1", type: "sow", category: "vaccine", name: "PRRS" } },
    res
  );
  assert.equal(res.statusCode, 404);
});

test("createMyRecord — 201 inherits ownerId/farmId from the breeding", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active", can_manage_care: true }] },
    { rows: [BREEDING_ROW] },
    { rows: [{ id: "s1", farm_id: "farm-1", archived: false }] },
    { rows: [RECORD_ROW] },
  ]);
  const res = makeRes();
  await withFutureCycle(() =>
    createMyRecord(
      {
        user: { uid: "cg-1" },
        userProfile: { displayName: "Ana", role: "Caretaker" },
        body: { breedingId: "b1", type: "sow", category: "vaccine", name: "PRRS Vaccine", scheduledDate: FUTURE_2W_BF },
      },
      res
    )
  );
  assert.equal(res.statusCode, 201);
});

test("createMyRecord — sow-type, no breedingId, sow assigned to caller — 409 view-only, no INSERT", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active", can_manage_care: true }] },
    { rows: [{ id: "s1", farm_id: "farm-1", owner_id: "owner-1", archived: false }] }, // resolveMySow's sow lookup
    { rows: [{ ...RECORD_ROW, breeding_id: null }] },
  ]);
  const res = makeRes();
  await createMyRecord(
    {
      user: { uid: "cg-1" },
      userProfile: { displayName: "Ana", role: "Caretaker" },
      body: { sowId: "s1", type: "sow", category: "practice", name: "Deworming", scheduledDate: "2026-05-01" },
    },
    res
  );
  assert.equal(res.statusCode, 409);
  assert.equal(calls.some((c) => /INSERT INTO vaccination_records/.test(c.sql)), false);
});

test("createMyRecord — sow-type, no breedingId, sow NOT assigned to caller — 404", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ id: "s1", farm_id: "farm-2", owner_id: "owner-1", archived: false }] },
  ]);
  const res = makeRes();
  await createMyRecord(
    { user: { uid: "cg-1" }, body: { sowId: "s1", type: "sow", category: "practice", name: "Deworming" } },
    res
  );
  assert.equal(res.statusCode, 404);
});

test("createMyRecord — piglet-type with no breedingId is rejected (400)", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active", can_manage_care: true }] },
    { rows: [{ id: "s1", farm_id: "farm-1", owner_id: "owner-1", archived: false }] },
  ]);
  const res = makeRes();
  await createMyRecord(
    { user: { uid: "cg-1" }, body: { sowId: "s1", type: "piglet", category: "vaccine", name: "Iron Injection" } },
    res
  );
  assert.equal(res.statusCode, 400);
});

// ── updateRecord ─────────────────────────────────────────────────────────

test("updateRecord — 404 when not found / wrong farm", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await updateRecord({ ...REQ, params: { id: "missing" }, body: { name: "New Name" } }, res);
  assert.equal(res.statusCode, 404);
});

test("updateRecord — 400 on an invalid category", async () => {
  queuePool([{ rows: [RECORD_ROW] }]);
  const res = makeRes();
  await updateRecord({ ...REQ, params: { id: "v1" }, body: { category: "dewormer" } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateRecord — 400 when name is cleared to empty", async () => {
  queuePool([{ rows: [RECORD_ROW] }]);
  const res = makeRes();
  await updateRecord({ ...REQ, params: { id: "v1" }, body: { name: "   " } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateRecord — 200 updates name/notes on an incomplete record", async () => {
  queuePool([
    { rows: [RECORD_ROW] },
    { rows: [{ ...RECORD_ROW, name: "PRRS Booster", notes: "2nd dose" }] },
  ]);
  const res = makeRes();
  await updateRecord({ ...REQ, params: { id: "v1" }, body: { name: "PRRS Booster", notes: "2nd dose" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.record.name, "PRRS Booster");
});

test("updateRecord — completion fields are ignored on an incomplete record (not in the SET clause)", async () => {
  const calls = queuePool([{ rows: [RECORD_ROW] }]);
  const res = makeRes();
  // RECORD_ROW.completed is false, so completedBy here must be a no-op —
  // the update becomes "nothing but updated_at changed" and short-circuits
  // to returning the current row without a second query.
  await updateRecord({ ...REQ, params: { id: "v1" }, body: { completedBy: "Someone" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.filter((c) => /UPDATE vaccination_records/.test(c.sql)).length, 0);
});

test("updateRecord — completion fields ARE editable on an already-completed record", async () => {
  const completedRow = { ...RECORD_ROW, completed: true, completed_date: "2026-03-20", completed_by: "Kurt" };
  const calls = queuePool([
    { rows: [completedRow] },
    { rows: [{ ...completedRow, completed_by: "Ana" }] },
  ]);
  const res = makeRes();
  await updateRecord({ ...REQ, params: { id: "v1" }, body: { completedBy: "Ana" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.record.completedBy, "Ana");
  const updateCall = calls.find((c) => /UPDATE vaccination_records/.test(c.sql));
  assert.match(updateCall.sql, /completed_by/);
});

// ── completeRecord / undoRecord ──────────────────────────────────────────

// updateMyRecord — Caretaker edits go through the same assignment rule as
// every other /mine route (Caretaker Health page → Vaccination tab → Edit).

test("updateMyRecord — 404 when the sow isn't assigned to the caller (no UPDATE issued)", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [RECORD_ROW] },
    { rows: [{ farm_id: "farm-2", archived: false }] },
  ]);
  const res = makeRes();
  await updateMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" }, body: { name: "Hacked" } }, res);
  assert.equal(res.statusCode, 404);
  assert.ok(!calls.some((c) => /UPDATE vaccination_records/.test(c.sql)));
});

test("updateMyRecord — 404 when the record belongs to another farm", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...RECORD_ROW, farm_id: "farm-2" }] },
  ]);
  const res = makeRes();
  await updateMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" }, body: { name: "X" } }, res);
  assert.equal(res.statusCode, 404);
});

test("updateMyRecord — 200 when the caller is assigned the sow", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active", can_manage_care: true }] },
    { rows: [RECORD_ROW] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rows: [{ ...RECORD_ROW, name: "PRRS Booster" }] },
  ]);
  const res = makeRes();
  await updateMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" }, body: { name: "PRRS Booster" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.record.name, "PRRS Booster");
});

test("completeRecord — 404 when not found / wrong farm", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await completeRecord({ ...REQ, params: { id: "missing" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("completeRecord — 200 sets completed/completedDate/completedBy", async () => {
  const calls = queuePool([
    { rows: [RECORD_ROW] },
    { rows: [{ ...RECORD_ROW, completed: true, completed_date: "2026-03-20", completed_by: "Kurt • Owner" }] },
  ]);
  const res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.record.completed, true);
  assert.equal(res.body.record.completedBy, "Kurt • Owner");
  const updateCall = calls.find((c) => /UPDATE vaccination_records/.test(c.sql));
  assert.equal(updateCall.params[1], "Kurt • Owner"); // defaults to actionByLabel(req)
});

test("completeRecord — honors a caller-supplied completedDate/completedBy/completionNotes", async () => {
  const calls = queuePool([
    { rows: [RECORD_ROW] },
    { rows: [{ ...RECORD_ROW, completed: true }] },
  ]);
  const res = makeRes();
  await completeRecord(
    {
      ...REQ,
      params: { id: "v1" },
      // within the record's 2w-bf window (opens 2026-04-01), not in the future
      body: { completedDate: "2026-04-02", completedBy: "Ana", completionNotes: "Given with feed" },
    },
    res
  );
  assert.equal(res.statusCode, 200);
  const updateCall = calls.find((c) => /UPDATE vaccination_records/.test(c.sql));
  assert.deepEqual(updateCall.params.slice(0, 3), ["2026-04-02", "Ana", "Given with feed"]);
});

test("undoRecord — 200 clears all three completion fields", async () => {
  const completedRow = { ...RECORD_ROW, completed: true, completed_date: "2026-03-20", completed_by: "Kurt" };
  const calls = queuePool([
    { rows: [completedRow] },
    { rows: [RECORD_ROW] },
  ]);
  const res = makeRes();
  await undoRecord({ ...REQ, params: { id: "v1" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.record.completed, false);
  const updateCall = calls.find((c) => /UPDATE vaccination_records/.test(c.sql));
  assert.match(updateCall.sql, /completed_date = NULL/);
  assert.match(updateCall.sql, /completed_by = NULL/);
  assert.match(updateCall.sql, /completion_notes = NULL/);
});

// ── Caretaker completion/undo authorization ─────────────────────────────

test("completeMyRecord — a plan given to another caretaker is theirs: 403 'given to Maria', nothing changed", async () => {
  const given = {
    ...RECORD_ROW,
    linked_task: { id: "t1", assigned_to: "c2", assignee_name: "Maria", completed: false, due_date: "2026-04-01", title: "Give PRRS" },
  };
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [given] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
  ]);
  const res = makeRes();
  await completeMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /given to Maria/);
  assert.equal(calls.some((c) => /UPDATE vaccination_records/.test(c.sql)), false);
});

test("completeMyRecord — 404 for another farm's sow", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [RECORD_ROW] },
    { rows: [{ farm_id: "farm-2", archived: false }] },
  ]);
  const res = makeRes();
  await completeMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("undoMyRecord — 200 when the caller is assigned the sow", async () => {
  const completedRow = { ...RECORD_ROW, completed: true, completed_date: "2026-03-20", completed_by_uid: "cg-1" };
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [completedRow] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rows: [RECORD_ROW] },
  ]);
  const res = makeRes();
  await undoMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" } }, res);
  assert.equal(res.statusCode, 200);
});

// ── The pen cleaning / pen move: part of every pregnancy ─────────────────

const PEN_ROW = { ...RECORD_ROW, name: "Clean Farrowing Pen", category: "practice", timing_key: "10d-bf" };

test("updateRecord / deleteRecord — the pen cleaning / pen move can't be changed or removed (400)", async () => {
  for (const row of [PEN_ROW, { ...PEN_ROW, name: "Transfer to Farrowing Pen", timing_key: "7d-bf" }]) {
    let calls = queuePool([{ rows: [row] }]);
    let res = makeRes();
    await updateRecord({ ...REQ, params: { id: "v1" }, body: { notes: "x" } }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /part of every pregnancy/);
    assert.equal(calls.length, 1);
    calls = queuePool([{ rows: [row] }]);
    res = makeRes();
    await deleteRecord({ ...REQ, params: { id: "v1" } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(calls.some((c) => /DELETE/.test(c.sql)), false);
  }
});

test("completeMyRecord — the pen cleaning: 403 unless the caretaker farrows her", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [PEN_ROW] },
    { rows: [{ farm_id: "farm-1", archived: false }] }, // her caretaker…
    { rows: [{ farrowing_caretaker_id: null }] }, // …but the Owner farrows her
  ]);
  const res = makeRes();
  await completeMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /The Owner farrows her/);
  assert.equal(calls.some((c) => /UPDATE vaccination_records/.test(c.sql)), false);
});

test("undoMyRecord — the pen move: 403 unless the caretaker farrows her", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...PEN_ROW, name: "Transfer to Farrowing Pen", timing_key: "7d-bf", completed: true, completed_by_uid: "cg-1" }] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rows: [{ farrowing_caretaker_id: "c2" }] },
  ]);
  const res = makeRes();
  await undoMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" } }, res);
  assert.equal(res.statusCode, 403);
});

// ── deleteRecord / deleteMyRecord ────────────────────────────────────────

test("deleteRecord — 404 when not found / wrong farm", async () => {
  queuePool([{ rows: [] }]); // record lookup finds nothing
  const res = makeRes();
  await deleteRecord({ ...REQ, params: { id: "missing" } }, res);
  assert.equal(res.statusCode, 404);
});

test("deleteRecord — 200 on success, scoped by farm_id + owner_id", async () => {
  const calls = queuePool([{ rows: [RECORD_ROW] }, { rowCount: 1 }]);
  const res = makeRes();
  await deleteRecord({ ...REQ, params: { id: "v1" } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls[1].params, ["v1", "farm-1", "owner-1"]);
});

test("deleteMyRecord — 404 when the sow isn't assigned to the caller", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [RECORD_ROW] },
    { rows: [{ farm_id: "farm-2", archived: false }] },
  ]);
  const res = makeRes();
  await deleteMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" } }, res);
  assert.equal(res.statusCode, 404);
});

test("deleteMyRecord — 200 on success when assigned", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active", can_manage_care: true }] },
    { rows: [RECORD_ROW] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rowCount: 1 },
  ]);
  const res = makeRes();
  await deleteMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" } }, res);
  assert.equal(res.statusCode, 200);
});

// A plan the Owner gave a caretaker as a task: the caretaker can do it, but
// only the Owner can change or delete it (same as the Owner's tasks).
const OWNER_TASK = { id: "t1", assigned_to: "c1", assignee_name: "Kurtaker", completed: false, due_date: "2027-01-04", title: "Give E. coli Vaccine" };

test("updateMyRecord — 403 on a plan the Owner assigned as a task (no UPDATE issued)", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...RECORD_ROW, linked_task: OWNER_TASK }] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
  ]);
  const res = makeRes();
  await updateMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" }, body: { scheduledDate: "2027-02-01" } }, res);
  assert.equal(res.statusCode, 403);
  assert.ok(!calls.some((c) => /UPDATE vaccination_records/.test(c.sql)));
});

test("deleteMyRecord — 403 on a plan the Owner assigned as a task (no DELETE issued)", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...RECORD_ROW, linked_task: OWNER_TASK }] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
  ]);
  const res = makeRes();
  await deleteMyRecord({ user: { uid: "cg-1" }, params: { id: "v1" } }, res);
  assert.equal(res.statusCode, 403);
  assert.ok(!calls.some((c) => /DELETE FROM vaccination_records/.test(c.sql)));
});
