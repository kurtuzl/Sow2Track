// Pregnancy check, part 2: Heat Check tasks (completed by recording the
// check), caretaker pregnancy decisions behind the Owner's switch, and who
// decided.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { createTask, completeTask, reopenTask, completeMyTask } = require("../src/controllers/taskController");
const { recordCheck, deleteCheck } = require("../src/controllers/pregnancyCheckController");
const {
  confirmPregnancy,
  confirmMyPregnancy,
  markMyUnsuccessful,
  rebreed,
} = require("../src/controllers/breedingController");
const { setPregnancyPermission } = require("../src/controllers/caretakerController");
const { validateHeatCheckTask } = require("../src/utils/heatCheckTasks");
const { isTaskVisibleToCaretaker } = require("../src/utils/caretakerAccess");
const { manilaToday } = require("../src/utils/gestation");

function stubDb(routes) {
  const calls = [];
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    for (const [re, resp] of routes) if (re.test(sql)) return typeof resp === "function" ? resp(sql, params) : resp;
    return { rows: [], rowCount: 0 };
  };
  // Transactions go through pool.connect().
  pool.connect = async () => ({ query: pool.query, release() {} });
  return calls;
}
const makeRes = () => ({
  statusCode: 200,
  body: null,
  status(c) {
    this.statusCode = c;
    return this;
  },
  json(p) {
    this.body = p;
    return this;
  },
});
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const TODAY = manilaToday();
const BRED = addDays(TODAY, -20);

const OWNER = { farmId: "farm-1", user: { uid: "owner-1" }, userProfile: { displayName: "Kurt" } };
const TASK_ROW = {
  id: "t1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  assigned_to: "c1",
  created_by: "owner-1",
  completed_by: null,
  title: "Heat check - BELLA",
  description: "",
  category: "heat-check",
  due_date: TODAY,
  due_time: "09:00",
  completed: false,
  completed_at: null,
  completion_notes: null,
  created_at: null,
  updated_at: null,
  action: "heat_check",
  vaccination_record_id: null,
};

// ── Heat Check tasks ─────────────────────────────────────────────────────

test("validateHeatCheckTask: Heat Check category, a sow; any caretaker of the farm, or nobody (the Owner's own)", () => {
  assert.equal(validateHeatCheckTask({ category: "heat-check", sowId: "s1", assignedTo: "c1" }), null);
  assert.equal(validateHeatCheckTask({ category: "heat-check", sowId: "s1", assignedTo: null }), null);
  // No sow assignment any more: any caretaker the Owner picks.
  assert.equal(validateHeatCheckTask({ category: "heat-check", sowId: "s1", assignedTo: "c2" }), null);
  assert.match(validateHeatCheckTask({ category: "general", sowId: "s1" }), /Heat Check category/);
  assert.match(validateHeatCheckTask({ category: "heat-check", sowId: null }), /related sow/);
});

test("an unassigned Heat Check task is the Owner's own — never shown to the sow's caretaker", () => {
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: null, sow_id: "s1", action: "heat_check" }, { id: "c1" }, true), false);
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "c1", sow_id: "s1", action: "heat_check" }, { id: "c1" }, true), true);
});

const createRoutes = (waiting) => [
  [/SELECT farm_id, owner_id FROM sows WHERE id/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }],
  [/SELECT farm_id, owner_id, status FROM caretakers WHERE id/, {
    rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }],
  }],
  [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
  [/FROM breedings\s+WHERE sow_id = \$1 AND NOT completed AND pregnancy_status = 'pending'/, { rows: waiting ? [{ id: "b1", breeding_date: BRED }] : [] }],
  [/INSERT INTO tasks/, (_s, p) => ({ rows: [{ ...TASK_ROW, assigned_to: p[3], category: p[7], action: p[10] }] })],
  [/./, { rows: [], rowCount: 0 }],
];

test("createTask (heat_check): only for a sow waiting for her check", async () => {
  const body = { title: "Heat check - BELLA", dueDate: TODAY, category: "heat-check", sowId: "s1", assignedTo: "c1", action: "heat_check" };
  stubDb(createRoutes(true));
  let res = makeRes();
  await createTask({ ...OWNER, body }, res);
  assert.equal(res.statusCode, 201, JSON.stringify(res.body));
  assert.equal(res.body.task.action, "heat_check");

  stubDb(createRoutes(false));
  res = makeRes();
  await createTask({ ...OWNER, body }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /isn't waiting/);
});

test("a Heat Check task can't be ticked done while she's waiting — the check completes it; once decided it may close", async () => {
  const routes = (waiting) => [
    [/SELECT .* FROM tasks WHERE id = \$1/s, { rows: [TASK_ROW] }],
    [/FROM breedings\s+WHERE sow_id = \$1 AND NOT completed/, { rows: waiting ? [{ id: "b1", breeding_date: BRED }] : [] }],
    [/UPDATE tasks SET completed = true/, { rows: [{ ...TASK_ROW, completed: true }] }],
    [/./, { rows: [], rowCount: 0 }],
  ];
  stubDb(routes(true));
  let res = makeRes();
  await completeTask({ ...OWNER, params: { id: "t1" } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.reason, "HEAT_CHECK_TASK");

  stubDb(routes(false));
  res = makeRes();
  await completeTask({ ...OWNER, params: { id: "t1" } }, res);
  assert.equal(res.statusCode, 200);
});

test("completeMyTask: a caretaker completes a Heat Check task only by recording the check", async () => {
  stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }],
    [/SELECT .* FROM tasks WHERE id = \$1/s, { rows: [TASK_ROW] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
    [/./, { rows: [], rowCount: 0 }],
  ]);
  const res = makeRes();
  await completeMyTask({ params: { id: "t1" }, user: { uid: "ct-1" }, userProfile: { displayName: "Juan" }, body: {} }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.reason, "HEAT_CHECK_TASK");
});

const BREEDING = {
  id: "b1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  sow_number: "BELLA",
  breeding_date: BRED,
  pregnancy_status: "pending",
  completed: false,
};

test("recording a check completes the sow's open Heat Check task (linked to the check); the caretaker is told when the Owner did it", async () => {
  const calls = stubDb([
    [/FROM breedings WHERE id/, { rows: [BREEDING] }],
    [/INSERT INTO pregnancy_checks/, (_s, p) => ({
      rows: [{ id: "pc1", farm_id: p[0], breeding_id: p[1], sow_id: p[2], attempt_date: p[3], check_date: p[4], method: p[5],
        result: p[6], notes: p[7], checked_by_uid: p[8], checked_by_role: p[9], checked_by_name: p[10], task_id: null, created_at: null }],
    })],
    [/UPDATE tasks SET completed = true/, { rows: [{ id: "t1", assigned_to: "c1", title: "Heat check - BELLA", sow_id: "s1" }] }],
    [/./, { rows: [], rowCount: 0 }],
  ]);
  const res = makeRes();
  await recordCheck({ ...OWNER, params: { id: "b1" }, body: { method: "boar", result: "no-heat" } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.check.taskId, "t1");
  const complete = calls.find((c) => /UPDATE tasks SET completed = true/.test(c.sql));
  // The Owner: completed_by NULL; only this heat check's task (its round, from her breeding date).
  assert.deepEqual(complete.params.slice(0, 3), ["farm-1", "s1", null]);
  assert.equal(complete.params[4], 1);
  assert.ok(calls.some((c) => /UPDATE pregnancy_checks SET task_id/.test(c.sql)));
  const notice = calls.find((c) => /taskCompletedByOwner/.test(c.sql));
  assert.ok(notice);
  assert.equal(notice.params[1], "c1");
});

test("removing a check reopens its Heat Check task; undoing the task removes its check", async () => {
  let calls = stubDb([
    [/DELETE FROM pregnancy_checks WHERE id/, { rowCount: 1, rows: [{ task_id: "t1" }] }],
    [/./, { rows: [], rowCount: 0 }],
  ]);
  let res = makeRes();
  await deleteCheck({ ...OWNER, params: { checkId: "pc1" } }, res);
  assert.equal(res.statusCode, 200);
  const reopen = calls.find((c) => /UPDATE tasks SET completed = false/.test(c.sql));
  assert.deepEqual(reopen.params, ["t1"]);

  calls = stubDb([
    [/SELECT .* FROM tasks WHERE id = \$1/s, { rows: [{ ...TASK_ROW, completed: true, completed_by: null }] }],
    [/UPDATE tasks SET completed = false/, { rows: [{ ...TASK_ROW }] }],
    [/./, { rows: [], rowCount: 0 }],
  ]);
  res = makeRes();
  await reopenTask({ ...OWNER, params: { id: "t1" } }, res);
  assert.equal(res.statusCode, 200);
  assert.ok(calls.some((c) => /DELETE FROM pregnancy_checks WHERE task_id = \$1/.test(c.sql) && c.params[0] === "t1"));
});

// ── Caretaker decisions ──────────────────────────────────────────────────

const decisionRoutes = ({ allowed = true, farm = "farm-1", breeding = BREEDING } = {}) => [
  [/FROM caretakers WHERE caretaker_uid/, {
    rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active", can_decide_pregnancy: allowed }],
  }],
  [/FROM breedings WHERE id/, { rows: [breeding] }],
  [/SELECT farm_id, archived FROM sows/, { rows: [{ farm_id: farm, archived: false }] }],
  [/UPDATE breedings SET pregnancy_status/, (_s, p) => ({
    rows: [{ ...breeding, pregnancy_status: p[0], pregnancy_decided_by_uid: p[2], pregnancy_decided_by_name: p[3],
      pregnancy_decided_by_role: p[4], pregnancy_decided_at: new Date("2026-10-12T01:00:00Z"), breeding_attempts: [] }],
  })],
  [/./, { rows: [], rowCount: 0 }],
];
const CT_REQ = { params: { id: "b1" }, user: { uid: "ct-1" }, userProfile: { displayName: "Juan" }, body: {} };

test("caretaker Confirm: refused without the Owner's switch; with it, saved as theirs and the Owner is told", async () => {
  stubDb(decisionRoutes({ allowed: false }));
  let res = makeRes();
  await confirmMyPregnancy(CT_REQ, res);
  assert.equal(res.statusCode, 403);

  const calls = stubDb(decisionRoutes());
  res = makeRes();
  await confirmMyPregnancy(CT_REQ, res);
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(res.body.breeding.pregnancyStatus, "confirmed");
  assert.deepEqual(
    { role: res.body.breeding.decidedBy.role, name: res.body.breeding.decidedBy.name, userId: res.body.breeding.decidedBy.userId },
    { role: "Caretaker", name: "Juan", userId: "ct-1" }
  );
  const notice = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(notice.params[0], "pregnancyConfirmedByCaretaker");
  assert.equal(notice.params[2], "owner-1");
  // Same effect as the Owner's: the sow goes In Gestation.
  assert.ok(calls.some((c) => /UPDATE sows SET status/.test(c.sql) && c.params.includes("In Gestation")));
});

test("caretaker Unsuccessful: only a sow of their farm, only while waiting", async () => {
  stubDb(decisionRoutes({ farm: "farm-2" }));
  let res = makeRes();
  await markMyUnsuccessful(CT_REQ, res);
  assert.equal(res.statusCode, 404);

  stubDb(decisionRoutes({ breeding: { ...BREEDING, pregnancy_status: "confirmed" } }));
  res = makeRes();
  await markMyUnsuccessful(CT_REQ, res);
  assert.equal(res.statusCode, 409);

  const calls = stubDb(decisionRoutes());
  res = makeRes();
  await markMyUnsuccessful(CT_REQ, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.find((c) => /INSERT INTO notifications/.test(c.sql)).params[0], "breedingUnsuccessfulByCaretaker");
});

test("the Owner's Confirm records them as the decider; a rebreed clears it", async () => {
  let calls = stubDb([
    [/FROM breedings WHERE id/, { rows: [BREEDING] }],
    [/UPDATE breedings SET pregnancy_status/, (_s, p) => ({
      rows: [{ ...BREEDING, pregnancy_status: p[0], pregnancy_decided_by_uid: p[2], pregnancy_decided_by_name: p[3],
        pregnancy_decided_by_role: p[4], breeding_attempts: [] }],
    })],
    [/./, { rows: [], rowCount: 0 }],
  ]);
  let res = makeRes();
  await confirmPregnancy({ ...OWNER, params: { id: "b1" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breeding.decidedBy.role, "Owner");
  assert.equal(res.body.breeding.decidedBy.name, "Kurt");

  calls = stubDb([
    [/FROM breedings WHERE id/, { rows: [{ ...BREEDING, pregnancy_status: "unsuccessful", gestation_days: 114, breeding_attempts: [] }] }],
    [/./, { rows: [{ ...BREEDING }], rowCount: 1 }],
  ]);
  res = makeRes();
  await rebreed({ ...OWNER, params: { id: "b1" }, body: { breedingDate: TODAY } }, res);
  const update = calls.find((c) => /UPDATE breedings SET breeding_date/.test(c.sql));
  assert.ok(update, JSON.stringify(res.body));
  assert.match(update.sql, /pregnancy_decided_by_role = NULL/);
});

// ── The Owner's switch ───────────────────────────────────────────────────

test("setPregnancyPermission: active caretakers only; the caretaker is told when it changes", async () => {
  const row = { id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active", can_decide_pregnancy: false };
  let calls = stubDb([
    [/SELECT \* FROM caretakers WHERE id/, { rows: [row] }],
    [/UPDATE caretakers SET can_decide_pregnancy/, (_s, p) => ({ rows: [{ ...row, can_decide_pregnancy: p[0] }] })],
    [/./, { rows: [], rowCount: 0 }],
  ]);
  let res = makeRes();
  await setPregnancyPermission({ ...OWNER, params: { id: "c1" }, body: { canDecidePregnancy: true } }, res);
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(res.body.caretaker.canDecidePregnancy, true);
  const notice = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(notice.params[0], "pregnancyDecisionChanged");
  assert.deepEqual(JSON.parse(notice.params[3]), { allowed: true });

  stubDb([[/./, { rows: [] }]]);
  res = makeRes();
  await setPregnancyPermission({ ...OWNER, params: { id: "c1" }, body: { canDecidePregnancy: "yes" } }, res);
  assert.equal(res.statusCode, 400);

  calls = stubDb([[/SELECT \* FROM caretakers WHERE id/, { rows: [{ ...row, status: "pending" }] }], [/./, { rows: [] }]]);
  res = makeRes();
  await setPregnancyPermission({ ...OWNER, params: { id: "c1" }, body: { canDecidePregnancy: true } }, res);
  assert.equal(res.statusCode, 409);
});

test("createTask (heat_check): one open Heat Check task per sow (409)", async () => {
  const body = { title: "Heat check - BELLA", dueDate: TODAY, category: "heat-check", sowId: "s1", action: "heat_check" };
  stubDb([[/SELECT id FROM tasks WHERE sow_id = \$1 AND action = 'heat_check'/, { rows: [{ id: "t-old" }] }], ...createRoutes(true)]);
  const res = makeRes();
  await createTask({ ...OWNER, body }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.reason, "HEAT_CHECK_TASK_EXISTS");
});

test("listChecks also returns each sow's open Heat Check task (who and when)", async () => {
  const { listChecks } = require("../src/controllers/pregnancyCheckController");
  stubDb([
    [/FROM tasks t/, { rows: [{ id: "t1", sow_id: "s1", assigned_to: "c1", due_date: "2026-10-19", due_time: "07:00", caretaker_email: "j@farm.com", display_name: "Juan" }] }],
    [/./, { rows: [] }],
  ]);
  const res = makeRes();
  await listChecks({ farmId: "farm-1" }, res);
  assert.deepEqual(res.body.openTasks, [{ taskId: "t1", sowId: "s1", assignedTo: "c1", assigneeName: "Juan", dueDate: "2026-10-19", dueTime: "07:00", round: 1 }]);
});

// "Not pregnant": nobody can tell before Day 18 — unless heat was recorded.
test("markUnsuccessful — refused before Day 18 without a heat check; allowed once heat was seen; Undo reopens it", async () => {
  const { markUnsuccessful, undoUnsuccessful } = require("../src/controllers/breedingController");
  const early = {
    id: "b9", farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1", sow_number: "BELLA",
    breeding_date: addDays(TODAY, -6), pregnancy_status: "pending", completed: false,
    breeding_attempts: [{ date: addDays(TODAY, -6), result: "pending" }],
  };
  stubDb([[/FROM breedings WHERE id/, { rows: [early] }]]);
  let res = makeRes();
  await markUnsuccessful({ ...OWNER, params: { id: "b9" }, body: {} }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Too early to decide/);

  let saved = null;
  stubDb([
    [/FROM breedings WHERE id/, { rows: [early] }],
    [/FROM pregnancy_checks/, { rows: [{ "?column?": 1 }] }],
    [/UPDATE breedings SET pregnancy_status/, (sql, params) => {
      saved = JSON.parse(params[1]);
      return { rows: [{ ...early, pregnancy_status: "unsuccessful" }] };
    }],
  ]);
  res = makeRes();
  await markUnsuccessful({ ...OWNER, params: { id: "b9" }, body: { reason: "heat-seen" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(saved[0].reason, "heat-seen");

  stubDb([
    [/FROM breedings WHERE id/, { rows: [{ ...early, pregnancy_status: "unsuccessful" }] }],
    [/UPDATE breedings SET pregnancy_status = 'pending'/, { rows: [early] }],
  ]);
  res = makeRes();
  await undoUnsuccessful({ ...OWNER, params: { id: "b9" } }, res);
  assert.equal(res.statusCode, 200);
});

test("updateBreeding — the date can't move past her first recorded heat check", async () => {
  const { updateBreeding } = require("../src/controllers/breedingController");
  const row = {
    id: "b8", farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1", sow_number: "BELLA",
    breeding_date: addDays(TODAY, -25), pregnancy_status: "pending", completed: false, gestation_days: 114,
    breeding_attempts: [{ date: addDays(TODAY, -25), result: "pending" }],
  };
  stubDb([
    [/FROM breedings WHERE id/, { rows: [row] }],
    [/MIN\(check_date\)/, { rows: [{ heat: addDays(TODAY, -5), health: null }] }],
  ]);
  const res = makeRes();
  await updateBreeding({ ...OWNER, params: { id: "b8" }, body: { breedingDate: addDays(TODAY, -2) } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.reason, "AFTER_HEAT_CHECK");
});
