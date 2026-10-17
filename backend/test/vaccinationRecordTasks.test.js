// Vaccination / Medication / Practice tasks — a task (its own category) linked
// to one planned record of its sow (tasks.action = 'vaccination_record').
// Same stubbing approach as taskController.test.js: pool.query is a response
// queue consumed in call order; pool.connect hands out a client with its own
// queue; the sow's breedings come from the controller's `lifecycle` stub.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { manilaToday } = require("../src/utils/gestation");
const {
  validateVaccinationRecordTask,
  vaccinationRecordTaskEditError,
} = require("../src/utils/vaccinationRecordTasks");
const {
  createTask,
  updateTask,
  completeMyTask,
  reopenMyTask,
  completeTask,
  createMyTask,
  updateMyTask,
} = require("../src/controllers/taskController");
const vax = require("../src/controllers/vaccinationRecordController");

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const TODAY = manilaToday();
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

function queueTransaction(clientResponses) {
  let i = 0;
  const calls = [];
  pool.connect = async () => ({
    query: async (sql, params) => {
      calls.push({ sql, params });
      const next = clientResponses[i++];
      if (next instanceof Error) throw next;
      return next ?? {};
    },
    release: () => {},
  });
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

// She's In Gestation, farrowing in `days` days.
const gestating = (days) => {
  vax.lifecycle.loadSowBreedings = async () => [
    {
      id: "b1",
      breeding_date: addDays(TODAY, days - 114),
      expected_farrowing_date: addDays(TODAY, days),
      farrowing_date: null,
      pregnancy_status: "confirmed",
      completed: false,
    },
  ];
};

const RECORD = {
  id: "v1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  breeding_id: "b1",
  type: "sow",
  name: "Mycoplasma Vaccine",
  category: "vaccine",
  timing_key: "2w-bf",
  scheduled_date: TODAY,
  completed: false,
  completed_date: null,
  linked_task_id: null,
};

const TASK_ROW = {
  id: "t1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  assigned_to: "c1",
  created_by: "owner-1",
  completed_by: null,
  title: "Give Mycoplasma Vaccine — SW-001",
  description: "",
  category: "vaccination",
  due_date: TODAY,
  due_time: "09:00",
  completed: false,
  completed_at: null,
  completion_notes: null,
  created_at: new Date("2026-02-01T00:00:00.000Z"),
  action: "vaccination_record",
  vaccination_record_id: "v1",
};

// ── Pure rules ───────────────────────────────────────────────────────────

test("validateVaccinationRecordTask — its own category, the plan's sow, its caretaker, an open dated plan with no task", () => {
  const ok = { category: "vaccination", sowId: "s1", assignedTo: "c1", sowAssignedTo: "c1", record: RECORD };
  assert.equal(validateVaccinationRecordTask(ok), null);
  assert.match(validateVaccinationRecordTask({ ...ok, category: "feeding" }), /Vaccination, Medication & Practice category/);
  assert.match(validateVaccinationRecordTask({ ...ok, record: null }), /not found/);
  assert.match(validateVaccinationRecordTask({ ...ok, sowId: "s2" }), /related sow/);
  assert.match(validateVaccinationRecordTask({ ...ok, assignedTo: null }), /assigned to a caretaker/);
  assert.match(validateVaccinationRecordTask({ ...ok, sowAssignedTo: "c2" }), /responsible for that sow/);
  assert.match(validateVaccinationRecordTask({ ...ok, record: { ...RECORD, completed: true } }), /already done/);
  assert.match(
    validateVaccinationRecordTask({ ...ok, record: { ...RECORD, scheduled_date: null } }),
    /no date yet/
  );
  assert.match(
    validateVaccinationRecordTask({ ...ok, record: { ...RECORD, linked_task_id: "t9" } }),
    /already has a task/
  );
  // Editing the task that already owns the plan is fine.
  assert.equal(validateVaccinationRecordTask({ ...ok, record: { ...RECORD, linked_task_id: "t9" }, taskId: "t9" }), null);
});

test("vaccinationRecordTaskEditError — sow, category and due date come from the plan; reassign only to the sow's caretaker", () => {
  assert.equal(vaccinationRecordTaskEditError({ title: "New", dueDate: TODAY, sowId: "s1" }, TASK_ROW, "c1"), null);
  assert.match(vaccinationRecordTaskEditError({ dueDate: addDays(TODAY, 1) }, TASK_ROW, "c1"), /follows the plan/);
  assert.match(vaccinationRecordTaskEditError({ sowId: "s2" }, TASK_ROW, "c1"), /stays on its plan's sow/);
  assert.match(vaccinationRecordTaskEditError({ category: "feeding" }, TASK_ROW, "c1"), /Vaccination, Medication & Practice category/);
  assert.match(vaccinationRecordTaskEditError({ action: null }, TASK_ROW, "c1"), /create a new task/);
  assert.match(vaccinationRecordTaskEditError({ vaccinationRecordId: "v2" }, TASK_ROW, "c1"), /can't be changed/);
  assert.match(vaccinationRecordTaskEditError({ assignedTo: "c2" }, TASK_ROW, "c1"), /responsible for that sow/);
  assert.match(vaccinationRecordTaskEditError({ assignedTo: null }, TASK_ROW, "c1"), /assigned to a caretaker/);
});

// ── createTask ───────────────────────────────────────────────────────────

const PLAN_BODY = {
  title: "Give Mycoplasma Vaccine — SW-001",
  category: "vaccination",
  assignedTo: "c1",
  action: "vaccination_record",
  vaccinationRecordId: "v1",
};
const ACTIVE_CARETAKER = { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] };

test("createTask — a plan's task takes the plan's sow and date, and is linked to it", async () => {
  gestating(14);
  const calls = queuePool([
    ACTIVE_CARETAKER, // assertCaretakerInFarm
    { rows: [RECORD] }, // the plan
    { rows: [{ assigned_to: "c1" }] }, // the sow's caretaker
    { rows: [TASK_ROW] }, // INSERT
    {}, // taskAssigned notification
    { rows: [RECORD] }, // plan summary for the response
  ]);
  const res = makeRes();
  await createTask({ ...REQ, body: { ...PLAN_BODY, dueDate: "1999-01-01" } }, res);

  assert.equal(res.statusCode, 201);
  const insert = calls.find((c) => /INSERT INTO tasks/.test(c.sql));
  assert.equal(insert.params[2], "s1"); // sow from the plan
  assert.equal(insert.params[8], TODAY); // due date = the plan's date, not the body's
  assert.equal(insert.params[10], "vaccination_record");
  assert.equal(insert.params[11], "v1");
  assert.equal(res.body.task.vaccinationRecordId, "v1");
  assert.deepEqual(res.body.task.vaccinationRecord, {
    id: "v1",
    name: "Mycoplasma Vaccine",
    category: "vaccine",
    type: "sow",
    timingKey: "2w-bf",
    scheduledDate: TODAY,
    completed: false,
    completedDate: null,
  });
});

test("createTask — refuses a plan that's done, another caretaker's sow, or another farm's plan", async () => {
  gestating(14);
  for (const [record, sowCaretaker, message] of [
    [{ ...RECORD, completed: true }, "c1", /already done/],
    [RECORD, "c2", /responsible for that sow/],
    [{ ...RECORD, farm_id: "farm-2" }, "c1", /not found/],
  ]) {
    const calls = queuePool([ACTIVE_CARETAKER, { rows: [record] }, { rows: [{ assigned_to: sowCaretaker }] }]);
    const res = makeRes();
    await createTask({ ...REQ, body: PLAN_BODY }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, message);
    assert.equal(calls.some((c) => /INSERT INTO tasks/.test(c.sql)), false);
  }
});

test("createTask — refuses a plan from a cycle that isn't her current one", async () => {
  vax.lifecycle.loadSowBreedings = async () => []; // not in gestation / lactation
  const calls = queuePool([ACTIVE_CARETAKER, { rows: [RECORD] }, { rows: [{ assigned_to: "c1" }] }]);
  const res = makeRes();
  await createTask({ ...REQ, body: PLAN_BODY }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(calls.some((c) => /INSERT INTO tasks/.test(c.sql)), false);
});

test("createTask — a second task for the same plan gets 409", async () => {
  gestating(14);
  const duplicate = Object.assign(new Error("duplicate key"), { code: "23505" });
  queuePool([ACTIVE_CARETAKER, { rows: [RECORD] }, { rows: [{ assigned_to: "c1" }] }, duplicate]);
  const res = makeRes();
  await createTask({ ...REQ, body: PLAN_BODY }, res);
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /already has a task/);
});

// ── updateTask ───────────────────────────────────────────────────────────

test("updateTask — a plan's task keeps the plan's due date", async () => {
  const calls = queuePool([{ rows: [TASK_ROW] }, { rows: [{ assigned_to: "c1" }] }]);
  const res = makeRes();
  await updateTask({ ...REQ, params: { id: "t1" }, body: { dueDate: addDays(TODAY, 3) } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /follows the plan/);
  assert.equal(calls.some((c) => /UPDATE tasks/.test(c.sql)), false);
});

// ── Caretaker completes / undoes the task ───────────────────────────────

const CARETAKER_REQ = {
  user: { uid: "care-uid" },
  userProfile: { displayName: "Kurtaker", role: "Caretaker" },
  params: { id: "t1" },
  body: { completionNotes: "Given in the morning" },
};
const caretakerLookups = (taskRow) => [
  { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }, // findMyActiveCaretaker
  { rows: [taskRow] }, // the task
  { rows: [{ assigned_to: "c1" }] }, // sowIsMine
  { rows: [{ assigned_to: "c1" }] }, // still her caretaker
];
const RECORD_FULL = { ...RECORD, notes: "", completed_by: null, completion_notes: null, is_ad_hoc: false, linked_task: null };

test("completeMyTask — giving the planned vaccine marks the plan done too, in one transaction", async () => {
  gestating(14); // 2 weeks before: the window is open today
  queuePool([...caretakerLookups(TASK_ROW), {}, { rows: [{ display_name: "Kurtaker" }] }, { rows: [RECORD] }]);
  const tx = queueTransaction([
    {}, // BEGIN
    { rows: [RECORD_FULL] }, // the plan, locked
    { rows: [{ ...RECORD_FULL, completed: true, completed_date: TODAY }] }, // plan done
    { rows: [{ ...TASK_ROW, completed: true, completed_by: "care-uid" }] }, // task done
    {}, // COMMIT
  ]);
  const res = makeRes();
  await completeMyTask(CARETAKER_REQ, res);

  assert.equal(res.statusCode, 200);
  assert.equal(tx[0].sql, "BEGIN");
  assert.match(tx[2].sql, /UPDATE vaccination_records/);
  assert.deepEqual(tx[2].params, [TODAY, "Kurtaker • Caretaker", "Given in the morning", "v1", CARETAKER_REQ.user.uid]);
  assert.match(tx[3].sql, /UPDATE tasks SET completed = true/);
  assert.equal(tx[4].sql, "COMMIT");
  assert.equal(res.body.task.completed, true);
});

test("completeMyTask — before the plan's planned day: nothing is marked done (never early)", async () => {
  gestating(14); // its window is open today, but it's planned for 3 days from now
  queuePool(caretakerLookups(TASK_ROW));
  const tx = queueTransaction([{}, { rows: [{ ...RECORD_FULL, scheduled_date: addDays(TODAY, 3) }] }]);
  const res = makeRes();
  await completeMyTask(CARETAKER_REQ, res);

  assert.equal(res.statusCode, 400);
  assert.equal(tx.some((c) => /UPDATE (tasks|vaccination_records)/.test(c.sql)), false);
  assert.equal(tx[tx.length - 1].sql, "ROLLBACK");
});

test("reopenMyTask — Undo undoes the plan too, in one transaction", async () => {
  gestating(14);
  const done = { ...TASK_ROW, completed: true, completed_by: "care-uid", completed_at: new Date() };
  queuePool([...caretakerLookups(done), {}, { rows: [RECORD] }]);
  const tx = queueTransaction([
    {}, // BEGIN
    { rows: [{ ...RECORD_FULL, completed: true, completed_date: TODAY, completed_by: "Kurtaker • Caretaker" }] },
    { rows: [RECORD_FULL] }, // plan undone
    { rows: [TASK_ROW] }, // task reopened
    {}, // COMMIT
  ]);
  const res = makeRes();
  await reopenMyTask({ ...CARETAKER_REQ, body: {} }, res);

  assert.equal(res.statusCode, 200);
  assert.match(tx[2].sql, /SET completed = false, completed_date = NULL/);
  assert.match(tx[3].sql, /UPDATE tasks SET completed = false/);
  assert.equal(tx[4].sql, "COMMIT");
});

test("completeTask (Owner) — the plan is marked done with the Owner's name", async () => {
  gestating(14);
  queuePool([{ rows: [TASK_ROW] }, {}, { rows: [{ display_name: "Kurt" }] }, { rows: [RECORD] }]);
  const tx = queueTransaction([
    {},
    { rows: [RECORD_FULL] },
    { rows: [{ ...RECORD_FULL, completed: true, completed_date: TODAY }] },
    { rows: [{ ...TASK_ROW, completed: true }] },
    {},
  ]);
  const res = makeRes();
  await completeTask({ ...REQ, params: { id: "t1" }, body: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(tx[2].params[1], "Kurt • Owner");
});

// ── The plan's side ──────────────────────────────────────────────────────

const LINKED = { id: "t1", assigned_to: "c1", assignee_name: "Kurtaker", completed: false, due_date: TODAY, title: "Give Mycoplasma Vaccine" };

test("completeRecord — marking the plan done completes its task and tells the caretaker", async () => {
  gestating(14);
  const calls = queuePool([
    { rows: [{ ...RECORD_FULL, linked_task: LINKED }] }, // getOwned
    { rows: [{ ...RECORD_FULL, completed: true, completed_date: TODAY, linked_task: LINKED }] }, // plan done
    { rows: [{ id: "t1", farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1", assigned_to: "c1", title: "Give Mycoplasma Vaccine" }] },
    {}, // notification
  ]);
  const res = makeRes();
  await vax.completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res);

  assert.equal(res.statusCode, 200);
  assert.match(calls[2].sql, /UPDATE tasks SET completed = true/);
  assert.deepEqual(calls[2].params, ["v1", null, null]); // Owner-completed: completed_by stays null
  assert.match(calls[3].sql, /INSERT INTO notifications/);
  assert.equal(calls[3].params[0], "taskCompletedByOwner");
  assert.equal(res.body.record.task.completed, true);
});

test("updateRecord — moving the plan's date moves its task's due date", async () => {
  gestating(14);
  const moved = addDays(TODAY, 1);
  const calls = queuePool([
    { rows: [{ ...RECORD_FULL, linked_task: LINKED }] }, // getOwned
    { rows: [{ ...RECORD_FULL, scheduled_date: moved, linked_task: LINKED }] }, // UPDATE plan
    {}, // sync task date
    { rows: [{ ...RECORD_FULL, scheduled_date: moved, linked_task: { ...LINKED, due_date: moved } }] },
  ]);
  const res = makeRes();
  await vax.updateRecord({ ...REQ, params: { id: "v1" }, body: { scheduledDate: moved } }, res);

  assert.equal(res.statusCode, 200);
  assert.match(calls[2].sql, /UPDATE tasks t SET due_date = vr.scheduled_date/);
  assert.deepEqual(calls[2].params, ["v1"]);
  assert.equal(res.body.record.task.dueDate, moved);
});

test("deleteRecord — its task goes with it and the caretaker is told", async () => {
  gestating(14);
  const calls = queuePool([
    { rows: [{ ...RECORD_FULL, linked_task: LINKED }] }, // getOwned
    { rowCount: 1 }, // DELETE (the task cascades)
    {}, // notification
  ]);
  const res = makeRes();
  await vax.deleteRecord({ ...REQ, params: { id: "v1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.match(calls[2].sql, /INSERT INTO notifications/);
  assert.equal(calls[2].params[0], "taskDeletedByOwner");
  assert.equal(calls[2].params[2], "c1");
});

test("listLinkableRecords — only her current cycle's open, dated plans without a task", async () => {
  gestating(14);
  queuePool([
    { rows: [{ id: "s1", farm_id: "farm-1", owner_id: "owner-1" }] },
    {
      rows: [
        { ...RECORD_FULL, id: "v1" },
        { ...RECORD_FULL, id: "v2", linked_task: LINKED }, // already has a task
        { ...RECORD_FULL, id: "v3", breeding_id: "old" }, // a past cycle
        { ...RECORD_FULL, id: "v4", linked_task: { ...LINKED, id: "t7" } }, // the task being edited
      ],
    },
  ]);
  const res = makeRes();
  await vax.listLinkableRecords({ ...REQ, query: { sowId: "s1", taskId: "t7" } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(
    res.body.records.map((r) => r.id),
    ["v1", "v4"]
  );
});

// ── The "Vaccination, Medication & Practice" category ───────────────────

test("createTask — that category needs a plan", async () => {
  const calls = queuePool([]);
  const res = makeRes();
  await createTask({ ...REQ, body: { title: "Vaccinate", category: "vaccination", dueDate: TODAY } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Choose the planned vaccine/);
  assert.equal(calls.length, 0);
});

test("createTask — no assignee chosen: the task goes to the sow's own caretaker", async () => {
  gestating(14);
  const calls = queuePool([
    { rows: [RECORD] }, // the plan
    { rows: [{ assigned_to: "c1" }] }, // the sow's caretaker
    ACTIVE_CARETAKER, // she's an active caretaker of this farm
    { rows: [TASK_ROW] }, // INSERT
    {}, // notification
    { rows: [RECORD] },
  ]);
  const res = makeRes();
  const { assignedTo: _ignored, ...body } = PLAN_BODY;
  await createTask({ ...REQ, body: { ...body, action: undefined } }, res);
  assert.equal(res.statusCode, 201);
  const insert = calls.find((c) => /INSERT INTO tasks/.test(c.sql));
  assert.equal(insert.params[3], "c1");
  assert.equal(insert.params[7], "vaccination");
  assert.equal(insert.params[10], "vaccination_record");
});

test("createTask — a plan task in another category is refused", async () => {
  gestating(14);
  queuePool([ACTIVE_CARETAKER, { rows: [RECORD] }, { rows: [{ assigned_to: "c1" }] }]);
  const res = makeRes();
  await createTask({ ...REQ, body: { ...PLAN_BODY, category: "health-monitoring" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Vaccination, Medication & Practice category/);
});

test("updateTask — an ordinary task can't be switched to that category", async () => {
  const calls = queuePool([{ rows: [{ ...TASK_ROW, action: null, vaccination_record_id: null, category: "general" }] }]);
  const res = makeRes();
  await updateTask({ ...REQ, params: { id: "t1" }, body: { category: "vaccination" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /create a new task/);
  assert.equal(calls.some((c) => /UPDATE tasks/.test(c.sql)), false);
});

test("createMyTask / updateMyTask — a caretaker can't use that category", async () => {
  const caretaker = { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] };
  queuePool([caretaker]);
  const res = makeRes();
  await createMyTask({ ...CARETAKER_REQ, body: { title: "Vaccinate", category: "vaccination", dueDate: TODAY } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Only the farm owner/);

  const mine = { ...TASK_ROW, action: null, vaccination_record_id: null, category: "general", created_by: "care-uid" };
  queuePool([caretaker, { rows: [mine] }]);
  const res2 = makeRes();
  await updateMyTask({ ...CARETAKER_REQ, params: { id: "t1" }, body: { category: "vaccination" } }, res2);
  assert.equal(res2.statusCode, 400);
  assert.match(res2.body.message, /Only the farm owner/);
});

test("listLinkableRecords — without a sow: every sow's plans, each judged by her own cycle", async () => {
  vax.lifecycle.loadSowBreedings = async (sowId) =>
    sowId === "s1"
      ? [{ id: "b1", breeding_date: addDays(TODAY, -100), expected_farrowing_date: addDays(TODAY, 14), farrowing_date: null, pregnancy_status: "confirmed", completed: false }]
      : []; // s2: not in gestation / lactation
  queuePool([
    {
      rows: [
        { ...RECORD_FULL, id: "v1", sow_id: "s1" },
        { ...RECORD_FULL, id: "v2", sow_id: "s2", breeding_id: "b9" },
      ],
    },
  ]);
  const res = makeRes();
  await vax.listLinkableRecords({ ...REQ, query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.records.map((r) => r.id), ["v1"]);
});

test("listLinkableRecords — plans waiting for farrowing are listed too (shown as 'after she farrows')", async () => {
  gestating(40);
  const calls = queuePool([
    {
      rows: [
        { ...RECORD_FULL, id: "v1" },
        { ...RECORD_FULL, id: "pig", type: "piglet", timing_key: "birth", scheduled_date: null },
      ],
    },
  ]);
  const res = makeRes();
  await vax.listLinkableRecords({ ...REQ, query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.records.map((r) => [r.id, r.scheduledDate]), [
    ["v1", TODAY],
    ["pig", null],
  ]);
  assert.doesNotMatch(calls[0].sql, /scheduled_date IS NOT NULL/);
});

test("createTask — a plan still waiting for farrowing can't be given yet", async () => {
  gestating(40);
  queuePool([ACTIVE_CARETAKER, { rows: [{ ...RECORD, scheduled_date: null }] }, { rows: [{ assigned_to: "c1" }] }]);
  const res = makeRes();
  await createTask({ ...REQ, body: PLAN_BODY }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /no date yet/);
});
