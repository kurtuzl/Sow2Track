// Schedule recheck — a follow-up Health Assessment task from View Assessment.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  getRecheck,
  scheduleRecheck,
  scheduleMyRecheck,
  recheckBlockReason,
  recheckLastDay,
  recheckDateError,
} = require("../src/controllers/assessmentRecheckController");
const { stageLoader } = require("../src/utils/assessmentStage");

const PREGNANT = [{ id: "b1", sow_id: "s1", completed: false, pregnancy_status: "confirmed", farrowing_date: null }];

function stubDb(routes) {
  const calls = [];
  const handle = async (sql, params) => {
    calls.push({ sql, params });
    for (const [re, resp] of routes) {
      if (re.test(sql)) return typeof resp === "function" ? resp(sql, params) : resp;
    }
    return { rows: [], rowCount: 0 };
  };
  pool.query = handle;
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

const ASSESSMENT = {
  id: "a1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  breeding_id: "b1",
  sow_id: "s1",
  sow_number: "AYUNS",
  risk_level: "medium",
  assessment_date: "2026-10-12",
  undone_at: null,
};

const OWNER_REQ = (body) => ({
  params: { id: "a1" },
  farmId: "farm-1",
  user: { uid: "owner-1" },
  userProfile: { displayName: "Kurt", role: "Owner" },
  body,
});

// A farm where a1 is the sow's latest assessment and c1 is her caretaker.
const routes = ({ assessment = ASSESSMENT, latest = "a1", openTask = null, caretakerUid = "ct-uid-1" } = {}) => [
  [/FROM health_assessments WHERE id/, { rows: assessment ? [assessment] : [] }],
  [/FROM health_assessments\s+WHERE sow_id/, { rows: latest ? [{ id: latest }] : [] }],
  [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
  [/FROM tasks t/, { rows: openTask ? [openTask] : [] }],
  [/FROM caretakers c LEFT JOIN users/, { rows: [{ display_name: "Kurtaker" }] }],
  [/FROM caretakers WHERE caretaker_uid/, { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }],
  [/SELECT id, farm_id, status FROM caretakers/, { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] }],
  [/INSERT INTO tasks/, (_sql, p) => ({ rows: [{ id: "t9", title: p[5], due_date: p[8], due_time: p[9], assigned_to: p[3] }] })],
  [/INSERT INTO notifications/, { rows: [] }],
  [/./, { rows: [] }],
];

test.beforeEach(() => {
  stageLoader.loadSowBreedings = async () => PREGNANT;
});

test("recheckBlockReason: only the latest Monitor / Needs Attention, while assessable", () => {
  const base = { assessment: ASSESSMENT, latestId: "a1", archived: false, caretakerId: "c1", openTask: null };
  assert.equal(recheckBlockReason(base), null);
  assert.equal(recheckBlockReason({ ...base, assessment: { ...ASSESSMENT, risk_level: "low" } }), "normal");
  assert.equal(recheckBlockReason({ ...base, latestId: "a2" }), "notLatest");
  // Any stage now — only an archived sow can't be rechecked.
  assert.equal(recheckBlockReason({ ...base, archived: true }), "notAssessable");
  assert.equal(recheckBlockReason({ ...base, openTask: { id: "t1" } }), "scheduled");
  assert.equal(recheckBlockReason({ ...base, caretakerId: null }), "noCaretaker");
});

test("recheck dates: today or later — no weaning limit any more", () => {
  assert.equal(recheckLastDay(), null);
  assert.equal(recheckDateError("2026-10-15", "2026-10-12"), null);
  assert.match(recheckDateError("2026-10-11", "2026-10-12"), /past/);
  assert.equal(recheckDateError("2026-11-08", "2026-10-12"), null);
  assert.match(recheckDateError("15/10/2026", "2026-10-12"), /YYYY-MM-DD/);
});

test("Owner schedules a recheck: a Health Assessment task for her caretaker, who is notified", async () => {
  const calls = stubDb(routes());
  const res = makeRes();
  await scheduleRecheck(OWNER_REQ({ dueDate: "2099-01-01", dueTime: "08:00", title: "Recheck: AYUNS" }), res);
  assert.equal(res.statusCode, 201);
  const insert = calls.find((c) => /INSERT INTO tasks/.test(c.sql));
  assert.deepEqual(
    [insert.params[2], insert.params[3], insert.params[4], insert.params[5], insert.params[7], insert.params[10]],
    ["s1", "c1", "owner-1", "Recheck: AYUNS", "health-monitoring", "health_assessment"]
  );
  const notice = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(notice.params[0], "taskAssigned");
  assert.equal(notice.params[2], "c1");
  assert.deepEqual(res.body.recheck, {
    taskId: "t9",
    title: "Recheck: AYUNS",
    dueDate: "2099-01-01",
    dueTime: "08:00",
    assignedTo: "c1",
    assigneeName: "Kurtaker",
  });
});

test("No second recheck while the sow has an open Health Assessment task", async () => {
  const openTask = { id: "t1", title: "Health Assessment - AYUNS", due_date: "2099-01-01", due_time: "08:00", assigned_to: "c1" };
  const calls = stubDb(routes({ openTask }));
  const res = makeRes();
  await scheduleRecheck(OWNER_REQ({ dueDate: "2099-01-01" }), res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.reason, "scheduled");
  assert.equal(res.body.recheck.taskId, "t1");
  assert.ok(!calls.some((c) => /INSERT INTO tasks/.test(c.sql)));
});

test("Normal results and older assessments can't schedule a recheck", async () => {
  stubDb(routes({ assessment: { ...ASSESSMENT, risk_level: "low" } }));
  let res = makeRes();
  await scheduleRecheck(OWNER_REQ({ dueDate: "2099-01-01" }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.reason, "normal");

  stubDb(routes({ latest: "a2" }));
  res = makeRes();
  await scheduleRecheck(OWNER_REQ({ dueDate: "2099-01-01" }), res);
  assert.equal(res.body.reason, "notLatest");
});

test("Another farm's assessment is not found", async () => {
  stubDb(routes({ assessment: { ...ASSESSMENT, farm_id: "farm-2" } }));
  const res = makeRes();
  await getRecheck(OWNER_REQ(), res);
  assert.equal(res.statusCode, 404);
});

test("GET tells the modal whether it can schedule, and the open recheck", async () => {
  stubDb(routes());
  const res = makeRes();
  await getRecheck(OWNER_REQ(), res);
  assert.equal(res.body.canSchedule, true);
  assert.equal(res.body.reason, null);
  assert.equal(res.body.recheck, null);
  assert.equal(res.body.lastDay, null);
});

test("Caretaker schedules a recheck for their own sow — assigned to themself, Owner notified", async () => {
  const calls = stubDb(routes());
  const res = makeRes();
  await scheduleMyRecheck(
    { params: { id: "a1" }, user: { uid: "ct-uid-1" }, userProfile: { displayName: "Kurtaker", role: "Caretaker" }, body: { dueDate: "2099-01-01" } },
    res
  );
  assert.equal(res.statusCode, 201);
  const insert = calls.find((c) => /INSERT INTO tasks/.test(c.sql));
  assert.equal(insert.params[3], "c1");
  assert.equal(insert.params[4], "ct-uid-1");
  assert.equal(insert.params[5], "Health Assessment Recheck - AYUNS");
  const notice = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(notice.params[0], "taskCreated");
});

// ── The Owner does the recheck ("Me") ─────────────────────────────────────

const { isTaskVisibleToCaretaker } = require("../src/utils/caretakerAccess");
const { validateHealthAssessmentTask } = require("../src/utils/healthAssessmentTasks");

test("Owner takes the recheck: an unassigned Health Assessment task, nobody notified", async () => {
  const calls = stubDb(routes());
  const res = makeRes();
  await scheduleRecheck(OWNER_REQ({ dueDate: "2099-01-01", assignTo: "me" }), res);
  assert.equal(res.statusCode, 201);
  const insert = calls.find((c) => /INSERT INTO tasks/.test(c.sql));
  assert.equal(insert.params[3], null);
  assert.equal(insert.params[10], "health_assessment");
  assert.ok(!calls.some((c) => /INSERT INTO notifications/.test(c.sql)));
  assert.equal(res.body.recheck.assignedTo, null);
});

test("No caretaker on the sow: the Owner can still take it — but not send it to a caretaker", async () => {
  const noCaretaker = routes().map(([re, resp]) =>
    String(re) === String(/SELECT assigned_to FROM sows/) ? [re, { rows: [{ assigned_to: null }] }] : [re, resp]
  );
  stubDb(noCaretaker);
  let res = makeRes();
  await getRecheck(OWNER_REQ(), res);
  assert.equal(res.body.reason, "noCaretaker");
  assert.equal(res.body.canSchedule, true);
  assert.equal(res.body.canAssignToMe, true);
  assert.equal(res.body.caretakerName, null);

  res = makeRes();
  await scheduleRecheck(OWNER_REQ({ dueDate: "2099-01-01" }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.reason, "noCaretaker");

  res = makeRes();
  await scheduleRecheck(OWNER_REQ({ dueDate: "2099-01-01", assignTo: "me" }), res);
  assert.equal(res.statusCode, 201);
});

test("A caretaker can't take an Owner-only recheck: assignTo 'me' is ignored for them", async () => {
  const calls = stubDb(routes());
  const res = makeRes();
  await scheduleMyRecheck(
    { params: { id: "a1" }, user: { uid: "ct-uid-1" }, userProfile: { displayName: "Kurtaker" }, body: { dueDate: "2099-01-01", assignTo: "me" } },
    res
  );
  assert.equal(res.statusCode, 201);
  assert.equal(calls.find((c) => /INSERT INTO tasks/.test(c.sql)).params[3], "c1");
});

test("The Owner's own Health Assessment task is never visible to the sow's caretaker", () => {
  const caretaker = { id: "c1" };
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: null, sow_id: "s1", action: "health_assessment" }, caretaker, true), false);
  // Other unassigned sow tasks a caretaker made: still shared.
  assert.equal(
    isTaskVisibleToCaretaker({ assigned_to: null, sow_id: "s1", action: null, created_by: "ct-uid", owner_id: "o1" }, caretaker, true),
    true,
  );
  assert.equal(isTaskVisibleToCaretaker({ assignedTo: null, sowId: "s1", action: "health_assessment" }, caretaker, true), false);
});

test("validateHealthAssessmentTask: the Owner's own may stay unassigned; others still need the caretaker", () => {
  const base = { category: "health-monitoring", sowId: "s1", assignedTo: null, sowAssignedTo: "c1" };
  assert.equal(validateHealthAssessmentTask({ ...base, ownerOwn: true }), null);
  assert.match(validateHealthAssessmentTask(base), /assigned to a caretaker/);
});
