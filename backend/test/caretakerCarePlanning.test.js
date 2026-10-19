// Caretaker Care Planning — what a caretaker may do with the vaccination /
// medication / practice records of their assigned sows, with the Owner's
// switch (caretakers.can_manage_care) off and on, and the switch itself.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const rules = require("../src/utils/caretakerCare");
const {
  createMyRecord,
  updateMyRecord,
  undoMyRecord,
  deleteMyRecord,
  buildCareNotification,
  lifecycle,
} = require("../src/controllers/vaccinationRecordController");
const { setCarePermission } = require("../src/controllers/caretakerController");
const { manilaToday } = require("../src/utils/gestation");
const { addDays } = require("../src/utils/vaccinationRules");

// A confirmed pregnancy, due in 30 days.
const EFD = addDays(manilaToday(), 30);
lifecycle.loadSowBreedings = async () => [
  {
    id: "b1",
    breeding_date: addDays(EFD, -114),
    expected_farrowing_date: EFD,
    farrowing_date: null,
    pregnancy_status: "confirmed",
    completed: false,
  },
];

function queuePool(responses) {
  let i = 0;
  const calls = [];
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    const next = responses[i++];
    if (next instanceof Error) throw next;
    return next ?? { rows: [], rowCount: 0 };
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

const ME = "care-uid";
const CARETAKER = (canManage) => ({ rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active", can_manage_care: canManage }] });
const BREEDING = { rows: [{ id: "b1", sow_id: "s1", farm_id: "farm-1", owner_id: "owner-1" }] };
const MY_SOW = { rows: [{ id: "s1", farm_id: "farm-1", archived: false }] };
const ROW = {
  id: "v1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  breeding_id: "b1",
  type: "sow",
  name: "Deworming",
  category: "medication",
  notes: "",
  timing_key: null,
  scheduled_date: addDays(manilaToday(), 3),
  completed: false,
  completed_date: null,
  completed_by: null,
  completion_notes: null,
  is_ad_hoc: false,
  created_by_uid: null,
  completed_by_uid: null,
  created_at: "2026-10-01T00:00:00.000Z",
  updated_at: "2026-10-01T00:00:00.000Z",
  linked_task: null,
};
const REQ = (extra) => ({ user: { uid: ME }, userProfile: { displayName: "Kurtaker", role: "Caretaker" }, ...extra });
const PLAN_BODY = { breedingId: "b1", type: "sow", category: "medication", name: "Deworming", scheduledDate: addDays(manilaToday(), 3) };
const DONE_BODY = { breedingId: "b1", type: "sow", category: "medication", name: "Antibiotic", isAdHoc: true, completedDate: manilaToday() };

// ── Pure rules ───────────────────────────────────────────────────────────

test("rules — without Care Planning: record care given only; change only your own; undo only your own", () => {
  const off = { can_manage_care: false };
  assert.equal(rules.createCareError(off, { isAdHoc: true }), null);
  assert.equal(rules.createCareError(off, { isAdHoc: false }), rules.PLAN_OWNER_ONLY);
  assert.equal(rules.changeCareError(off, ME, { created_by_uid: ME }), null);
  assert.equal(rules.changeCareError(off, ME, { created_by_uid: "owner-1" }), rules.CHANGE_OWNER_ONLY);
  assert.equal(rules.changeCareError(off, ME, { created_by_uid: null }), rules.CHANGE_OWNER_ONLY);
  assert.equal(rules.undoCareError(ME, { completed_by_uid: ME }), null);
  assert.equal(rules.undoCareError(ME, { completed_by_uid: "owner-1" }), rules.UNDO_NOT_YOURS);
  assert.equal(rules.undoCareError(ME, { completed_by_uid: null }), rules.UNDO_NOT_YOURS);
});

test("rules — with Care Planning: plan and change anything except a plan the Owner gave as a task", () => {
  const on = { can_manage_care: true };
  assert.equal(rules.createCareError(on, { isAdHoc: false }), null);
  assert.equal(rules.changeCareError(on, ME, { created_by_uid: "owner-1" }), null);
  assert.equal(rules.changeCareError(on, ME, { created_by_uid: ME, linked_task: { id: "t1" } }), rules.OWNER_TASK_LOCKED);
  // Undo stays "your own" even with the switch on.
  assert.equal(rules.undoCareError(ME, { completed_by_uid: "owner-1" }), rules.UNDO_NOT_YOURS);
});

// ── Controllers ──────────────────────────────────────────────────────────

test("createMyRecord — switch off: planning is refused (403, no INSERT)", async () => {
  const calls = queuePool([CARETAKER(false), BREEDING, MY_SOW]);
  const res = makeRes();
  await createMyRecord(REQ({ body: PLAN_BODY }), res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.message, rules.PLAN_OWNER_ONLY);
  assert.ok(!calls.some((c) => /INSERT INTO vaccination_records/.test(c.sql)));
});

test("createMyRecord — switch off: recording care given is allowed, saved as theirs, and the Owner is told", async () => {
  const saved = { ...ROW, name: "Antibiotic", is_ad_hoc: true, completed: true, completed_date: manilaToday(), created_by_uid: ME, completed_by_uid: ME };
  const calls = queuePool([CARETAKER(false), BREEDING, MY_SOW, { rows: [saved] }, { rows: [{ tag_id: "115 ngani" }] }, {}]);
  const res = makeRes();
  await createMyRecord(REQ({ body: DONE_BODY }), res);
  assert.equal(res.statusCode, 201);
  const insert = calls.find((c) => /INSERT INTO vaccination_records/.test(c.sql));
  assert.deepEqual(insert.params.slice(-2), [ME, ME]); // created_by_uid, completed_by_uid
  const note = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(note.params[0], "careUpdatedByCaretaker");
  assert.equal(JSON.parse(note.params[4]).action, "recorded");
  assert.equal(res.body.record.createdByUid, ME);
});

test("createMyRecord — switch on: planning is allowed; plans in a row collapse into one notification", async () => {
  const saved = { ...ROW, created_by_uid: ME };
  const calls = queuePool([CARETAKER(true), BREEDING, MY_SOW, { rows: [saved] }, { rows: [{ tag_id: "115 ngani" }] }, { rowCount: 1, rows: [{ id: "n1" }] }]);
  const res = makeRes();
  await createMyRecord(REQ({ body: PLAN_BODY }), res);
  assert.equal(res.statusCode, 201);
  assert.ok(calls.some((c) => /UPDATE notifications/.test(c.sql)), "merged into the recent one");
  assert.ok(!calls.some((c) => /INSERT INTO notifications/.test(c.sql)));
});

test("updateMyRecord — switch off: the Owner's plan can't be changed (403, no UPDATE)", async () => {
  const calls = queuePool([CARETAKER(false), { rows: [{ ...ROW, created_by_uid: "owner-1" }] }, MY_SOW]);
  const res = makeRes();
  await updateMyRecord(REQ({ params: { id: "v1" }, body: { name: "X" } }), res);
  assert.equal(res.statusCode, 403);
  assert.ok(!calls.some((c) => /UPDATE vaccination_records/.test(c.sql)));
});

test("updateMyRecord — switch off: their own entry can be changed", async () => {
  queuePool([CARETAKER(false), { rows: [{ ...ROW, created_by_uid: ME }] }, MY_SOW, { rows: [{ ...ROW, name: "Dewormer", created_by_uid: ME }] }]);
  const res = makeRes();
  await updateMyRecord(REQ({ params: { id: "v1" }, body: { name: "Dewormer" } }), res);
  assert.equal(res.statusCode, 200);
});

test("deleteMyRecord — switch off: the Owner's plan can't be removed (403, no DELETE)", async () => {
  const calls = queuePool([CARETAKER(false), { rows: [ROW] }, MY_SOW]);
  const res = makeRes();
  await deleteMyRecord(REQ({ params: { id: "v1" } }), res);
  assert.equal(res.statusCode, 403);
  assert.ok(!calls.some((c) => /DELETE FROM vaccination_records/.test(c.sql)));
});

test("deleteMyRecord — switch on: the Owner's plan can be removed, and the Owner is told", async () => {
  const calls = queuePool([CARETAKER(true), { rows: [ROW] }, MY_SOW, { rowCount: 1 }, { rows: [{ tag_id: "115 ngani" }] }, {}]);
  const res = makeRes();
  await deleteMyRecord(REQ({ params: { id: "v1" } }), res);
  assert.equal(res.statusCode, 200);
  const note = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(JSON.parse(note.params[4]).action, "deleted");
});

test("undoMyRecord — someone else's completion can't be undone, even with the switch on", async () => {
  const done = { ...ROW, completed: true, completed_date: manilaToday(), completed_by_uid: "owner-1" };
  const calls = queuePool([CARETAKER(true), { rows: [done] }, MY_SOW]);
  const res = makeRes();
  await undoMyRecord(REQ({ params: { id: "v1" } }), res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.message, rules.UNDO_NOT_YOURS);
  assert.ok(!calls.some((c) => /UPDATE vaccination_records/.test(c.sql)));
});

test("buildCareNotification — says who, what, which sow and how", () => {
  const n = buildCareNotification({ action: "planned", caretakerName: "Kurtaker", caretakerUid: ME, record: ROW, sowNumber: "115 ngani" });
  assert.deepEqual(n, {
    type: "careUpdatedByCaretaker",
    sowId: "s1",
    data: { action: "planned", caretakerName: "Kurtaker", caretakerUid: ME, name: "Deworming", category: "medication", sowNumber: "115 ngani", count: 1 },
  });
});

// ── The Owner's switch ───────────────────────────────────────────────────

const OWNER_REQ = (body) => ({ farmId: "farm-1", user: { uid: "owner-1" }, params: { id: "c1" }, body });
const CARETAKER_ROW = {
  id: "c1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  email: "kurt@farm.com",
  status: "active",
  caretaker_uid: null,
  can_manage_care: false,
  leave_request_status: null,
  invited_at: new Date("2026-01-01T00:00:00.000Z"),
  joined_at: new Date("2026-01-02T00:00:00.000Z"),
  created_at: new Date("2026-01-01T00:00:00.000Z"),
};

test("setCarePermission — turns Care Planning on and tells the caretaker", async () => {
  const calls = queuePool([{ rows: [CARETAKER_ROW] }, { rows: [{ ...CARETAKER_ROW, can_manage_care: true }] }, {}]);
  const res = makeRes();
  await setCarePermission(OWNER_REQ({ canManageCare: true }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretaker.canManageCare, true);
  assert.deepEqual(calls[1].params, [true, "c1"]);
  const note = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(note.params[0], "carePlanningChanged");
  assert.deepEqual(JSON.parse(note.params[3]), { allowed: true });
});

test("setCarePermission — no change, no notification", async () => {
  const calls = queuePool([{ rows: [CARETAKER_ROW] }, { rows: [CARETAKER_ROW] }]);
  const res = makeRes();
  await setCarePermission(OWNER_REQ({ canManageCare: false }), res);
  assert.equal(res.statusCode, 200);
  assert.ok(!calls.some((c) => /INSERT INTO notifications/.test(c.sql)));
});

test("setCarePermission — 400 without a true/false value; 404 for another farm's caretaker; 409 when not active", async () => {
  let res = makeRes();
  await setCarePermission(OWNER_REQ({ canManageCare: "yes" }), res);
  assert.equal(res.statusCode, 400);

  queuePool([{ rows: [{ ...CARETAKER_ROW, farm_id: "farm-2" }] }]);
  res = makeRes();
  await setCarePermission(OWNER_REQ({ canManageCare: true }), res);
  assert.equal(res.statusCode, 404);

  queuePool([{ rows: [{ ...CARETAKER_ROW, status: "pending" }] }]);
  res = makeRes();
  await setCarePermission(OWNER_REQ({ canManageCare: true }), res);
  assert.equal(res.statusCode, 409);
});

// ── "Record care given" dates ────────────────────────────────────────────

const { recordGivenRange, validateRecordGivenDate, PIGLETS_NOT_BORN_MESSAGE } = require("../src/utils/vaccinationRules");

test("recordGivenRange — in gestation: from her breeding date (sow only); after farrowing: from the farrowing date", () => {
  const today = "2026-10-11";
  const gestation = { status: "gestation", breeding: { breeding_date: "2026-09-01", farrowing_date: null } };
  const lactating = { status: "lactating", breeding: { breeding_date: "2026-05-01", farrowing_date: "2026-10-01" } };
  assert.deepEqual(recordGivenRange("sow", gestation, today), { min: "2026-09-01", max: today });
  assert.deepEqual(recordGivenRange("piglet", gestation, today), { error: PIGLETS_NOT_BORN_MESSAGE });
  assert.deepEqual(recordGivenRange("piglet", lactating, today), { min: "2026-10-01", max: today });

  assert.equal(validateRecordGivenDate("2026-09-01", "sow", gestation, today), null);
  assert.match(validateRecordGivenDate("2026-08-31", "sow", gestation, today), /breeding date/);
  assert.match(validateRecordGivenDate("2026-09-30", "sow", lactating, today), /farrowing date/);
  assert.match(validateRecordGivenDate("2026-10-12", "sow", lactating, today), /future/);
});

test("createMyRecord — care given dated before her breeding date is refused (400, no INSERT)", async () => {
  const calls = queuePool([CARETAKER(false), BREEDING, MY_SOW]);
  const res = makeRes();
  await createMyRecord(REQ({ body: { ...DONE_BODY, completedDate: addDays(EFD, -200) } }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /breeding date/);
  assert.ok(!calls.some((c) => /INSERT INTO vaccination_records/.test(c.sql)));
});

test("createMyRecord — piglet care given before she farrows is refused (400)", async () => {
  queuePool([CARETAKER(false), BREEDING, MY_SOW]);
  const res = makeRes();
  await createMyRecord(REQ({ body: { ...DONE_BODY, type: "piglet" } }), res);
  assert.equal(res.statusCode, 400);
  // Refused by the existing "waits for farrowing" rule.
  assert.match(res.body.message, /farrow/);
});
