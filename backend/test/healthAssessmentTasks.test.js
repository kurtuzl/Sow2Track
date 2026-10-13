// Health Assessment Tasks — the Owner's existing Task (tasks.action =
// 'health_assessment') is the request; submitting the sow's Health Risk
// Assessment completes it; Undo on the task reverses the current state while
// keeping the audit trail.
//
// SQL-pattern stub: each test declares how the "database" answers each kind
// of statement; every statement (pool AND transaction client) is recorded in
// one `calls` list so assertions can check exactly what was — and was NOT —
// written.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  createTask,
  updateTask,
  getMyTasks,
  completeMyTask,
  reopenMyTask,
} = require("../src/controllers/taskController");
const {
  createMyAssessment,
  updateMyAssessment,
  listAssessments,
  getMyHealthAssessments,
  getAssessmentHistory,
  getMyAssessmentHistory,
  serializeHistoryEntry,
  isActionTakenOnlyEdit,
} = require("../src/controllers/healthAssessmentController");
const { validateHealthAssessmentTask } = require("../src/utils/healthAssessmentTasks");
const { stageLoader } = require("../src/utils/assessmentStage");

// Sow s1 is in a confirmed pregnancy (assessable) unless a test says otherwise.
const PREGNANT = [{ id: "b1", completed: false, pregnancy_status: "confirmed", farrowing_date: null }];
stageLoader.loadSowBreedings = async () => PREGNANT;

function stubDb(routes) {
  const calls = [];
  const handle = async (sql, params) => {
    calls.push({ sql, params });
    for (const [re, resp] of routes) {
      if (re.test(sql)) {
        const value = typeof resp === "function" ? resp(sql, params) : resp;
        if (value instanceof Error) throw value;
        return value;
      }
    }
    return { rows: [], rowCount: 0 };
  };
  pool.query = handle;
  pool.connect = async () => ({ query: handle, release: () => {} });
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

const OWNER_REQ = { farmId: "farm-1", user: { uid: "owner-1" }, userProfile: { displayName: "Kurt", role: "Owner" } };
const MARIA = (uid = "ct-uid-1") => ({ user: { uid }, userProfile: { displayName: "Maria Santos", role: "Caretaker" } });
const CARETAKER_ROW = { id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" };

const TASK_CREATED_AT = new Date("2026-10-08T05:00:00.000Z"); // 1:00 PM Manila
const HA_TASK = {
  id: "t1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  assigned_to: "c1",
  created_by: "owner-1",
  completed_by: null,
  title: "Health Assessment - AYUN",
  description: "",
  category: "health-monitoring",
  due_date: "2026-10-08",
  due_time: "14:00",
  completed: false,
  completed_at: null,
  completion_notes: null,
  created_at: TASK_CREATED_AT,
  updated_at: TASK_CREATED_AT,
  action: "health_assessment",
};
const NORMAL_TASK = { ...HA_TASK, id: "t2", title: "Clean pen", category: "cleaning", action: null };

const BREEDING_ROW = {
  id: "b1",
  sow_id: "s1",
  sow_number: "AYUN",
  breeding_date: "2026-08-01",
  completed: false,
  pregnancy_status: "confirmed",
  farm_id: "farm-1",
  owner_id: "owner-1",
};
const VALID_FORM = {
  appetite: "normal",
  activityLevel: "normal",
  movement: "normal",
  physicalCondition: "no-concern",
  behavior: "normal",
  otherSigns: "none",
};
// Action Taken — the required last part of a task's assessment.
const ACTION = "Checked temperature and continued monitoring.";
const ASSESSMENT_ROW = {
  id: "a1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  breeding_id: "b1",
  sow_id: "s1",
  submitted_by: "ct-uid-1",
  sow_number: "AYUN",
  submitted_by_name: "Maria Santos",
  assessment_date: "2026-10-08",
  gestation_day: 68,
  appetite: "normal",
  activity_level: "normal",
  movement: "normal",
  physical_condition: "no-concern",
  behavior: "normal",
  other_signs: "none",
  notes: "",
  action_taken: "",
  action_taken_by: "",
  photos: [],
  risk_level: "low",
  risk_indicators: [],
  recommendation: "Keep going.",
  created_at: new Date("2026-10-08T06:35:00.000Z"), // 2:35 PM Manila
  updated_at: new Date("2026-10-08T06:35:00.000Z"),
  task_id: "t1",
  undone_at: null,
  undone_by_name: null,
};

const touches = (calls, re) => calls.some((c) => re.test(c.sql));
const find = (calls, re) => calls.find((c) => re.test(c.sql));
const all = (calls, re) => calls.filter((c) => re.test(c.sql));

/** Caretaker c1 (Maria), sow s1 assigned to c1, active confirmed breeding b1. */
const assignedRoutes = (extra = []) => [
  ...extra,
  [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
  [/FROM breedings WHERE id = \$1/, { rows: [BREEDING_ROW] }],
  [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
];

// ── 1–3. Owner creates; caretaker sees it ────────────────────────────────

test("1. Owner creates a Health Assessment task — explicit action, assigned to the sow's caretaker, caretaker notified", async () => {
  const calls = stubDb([
    [/SELECT farm_id, owner_id FROM sows/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }],
    [/SELECT farm_id, owner_id, status FROM caretakers/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
    [/INSERT INTO tasks/, (sql, params) => ({ rows: [{ ...HA_TASK, action: params[10] }] })],
  ]);
  const res = makeRes();
  await createTask(
    {
      ...OWNER_REQ,
      body: {
        title: "Health Assessment - AYUN",
        category: "health-monitoring",
        sowId: "s1",
        assignedTo: "c1",
        dueDate: "2026-10-08",
        dueTime: "14:00",
        action: "health_assessment",
      },
    },
    res
  );
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.task.action, "health_assessment");
  const insert = find(calls, /INSERT INTO tasks/);
  assert.equal(insert.params[10], "health_assessment");
  assert.equal(insert.params[3], "c1"); // assigned_to
  // 2. Assigned through the existing task notification (no request system).
  const note = find(calls, /INSERT INTO notifications/);
  assert.equal(note.params[0], "taskAssigned");
  assert.equal(note.params[2], "c1");
  assert.equal(touches(calls, /health_assessment_requests/), false);
});

test("1b. a Health Assessment task must be Health Monitoring, have a sow, and go to that sow's caretaker", async () => {
  assert.match(validateHealthAssessmentTask({ category: "cleaning", sowId: "s1", assignedTo: "c1", sowAssignedTo: "c1" }), /Health Monitoring/);
  assert.match(validateHealthAssessmentTask({ category: "health-monitoring", sowId: null, assignedTo: "c1", sowAssignedTo: null }), /sow/);
  assert.match(validateHealthAssessmentTask({ category: "health-monitoring", sowId: "s1", assignedTo: null, sowAssignedTo: "c1" }), /assigned/);
  assert.match(validateHealthAssessmentTask({ category: "health-monitoring", sowId: "s1", assignedTo: "c2", sowAssignedTo: "c1" }), /responsible/);
  assert.equal(validateHealthAssessmentTask({ category: "health-monitoring", sowId: "s1", assignedTo: "c1", sowAssignedTo: "c1" }), null);

  const calls = stubDb([
    [/SELECT farm_id, owner_id FROM sows/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }],
    [/SELECT farm_id, owner_id, status FROM caretakers/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c9" }] }],
  ]);
  const res = makeRes();
  await createTask(
    { ...OWNER_REQ, body: { title: "x", category: "health-monitoring", sowId: "s1", assignedTo: "c1", dueDate: "2026-10-08", action: "health_assessment" } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.equal(touches(calls, /INSERT INTO tasks/), false);
});

test("1e. the Owner may keep a Health Assessment task for themselves — even for a caretaker's sow", async () => {
  const calls = stubDb([
    [/SELECT farm_id, owner_id FROM sows/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
    [/INSERT INTO tasks/, (sql, params) => ({ rows: [{ ...HA_TASK, assigned_to: null, action: params[10] }] })],
  ]);
  const res = makeRes();
  await createTask(
    { ...OWNER_REQ, body: { title: "Health Assessment - AYUN", category: "health-monitoring", sowId: "s1", dueDate: "2026-10-08", action: "health_assessment" } },
    res
  );
  assert.equal(res.statusCode, 201);
  const insert = find(calls, /INSERT INTO tasks/);
  assert.equal(insert.params[3], null); // the Owner's own
  assert.equal(insert.params[10], "health_assessment");
});

test("1c. other Health Monitoring tasks stay ordinary (action null)", async () => {
  const calls = stubDb([
    [/SELECT farm_id, owner_id FROM sows/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }],
    [/INSERT INTO tasks/, (sql, params) => ({ rows: [{ ...HA_TASK, assigned_to: null, action: params[10] }] })],
  ]);
  const res = makeRes();
  await createTask(
    { ...OWNER_REQ, body: { title: "Check temperature", category: "health-monitoring", sowId: "s1", dueDate: "2026-10-08" } },
    res
  );
  assert.equal(res.statusCode, 201);
  assert.equal(find(calls, /INSERT INTO tasks/).params[10], null);
  assert.equal(res.body.task.action, null);
});

test("1d. editing a Health Assessment task out of shape (category changed) makes it an ordinary task", async () => {
  const calls = stubDb([
    [/SELECT [\s\S]* FROM tasks WHERE id = \$1/, { rows: [HA_TASK] }],
    [/UPDATE tasks SET/, (sql) => ({ rows: [{ ...HA_TASK, category: "cleaning", action: null }] })],
  ]);
  const res = makeRes();
  await updateTask({ ...OWNER_REQ, params: { id: "t1" }, body: { category: "cleaning" } }, res);
  assert.equal(res.statusCode, 200);
  const update = find(calls, /UPDATE tasks SET/);
  assert.match(update.sql, /action = \$/);
  assert.ok(update.params.includes(null));
});

test("3. the caretaker sees it in their normal task list, flagged as a Health Assessment task", async () => {
  stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/FROM tasks/, { rows: [HA_TASK, NORMAL_TASK] }],
  ]);
  const res = makeRes();
  await getMyTasks(MARIA(), res);
  assert.equal(res.statusCode, 200);
  const ha = res.body.tasks.find((t) => t.id === "t1");
  assert.equal(ha.action, "health_assessment");
  assert.equal(ha.sowId, "s1");
  assert.equal(res.body.tasks.find((t) => t.id === "t2").action, null);
});

// ── 4–11. Completing through the assessment ──────────────────────────────

const completionRoutes = (taskRow = HA_TASK, extra = []) =>
  assignedRoutes([
    ...extra,
    [/FROM tasks WHERE id = \$1/, { rows: [taskRow] }],
    [/INSERT INTO health_assessments/, (sql, params) => ({ rows: [{ ...ASSESSMENT_ROW, task_id: params[22] }] })],
    [/UPDATE tasks SET completed = true/, { rowCount: 1 }],
  ]);

test("6–9/11/18/19. submitting the assessment completes the task in ONE transaction; completedBy/completedAt correct; createdAt untouched; ONE notification", async () => {
  const calls = stubDb(completionRoutes());
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: ACTION } }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.completedTaskId, "t1");
  assert.equal(res.body.assessment.taskId, "t1");

  // 18. exactly one assessment record; 19. no task created.
  assert.equal(all(calls, /INSERT INTO health_assessments/).length, 1);
  assert.equal(find(calls, /INSERT INTO health_assessments/).params[22], "t1");
  assert.equal(touches(calls, /INSERT INTO tasks/), false);

  // 6–9. the task: completed, by Maria's own uid, at now(); created_at / due date never written.
  const complete = find(calls, /UPDATE tasks SET completed = true/);
  assert.match(complete.sql, /completed_at = now\(\)/);
  assert.match(complete.sql, /completed_by = \$2/);
  assert.match(complete.sql, /AND NOT completed/);
  assert.doesNotMatch(complete.sql, /created_at|due_date|due_time/);
  assert.deepEqual(complete.params, ["t1", "ct-uid-1"]);

  // Same transaction: BEGIN < assessment < task < history < COMMIT.
  const idx = (re) => calls.findIndex((c) => re.test(c.sql));
  assert.ok(idx(/^BEGIN$/) < idx(/INSERT INTO health_assessments/));
  assert.ok(idx(/INSERT INTO health_assessments/) < idx(/UPDATE tasks SET completed = true/));
  assert.ok(idx(/UPDATE tasks SET completed = true/) < idx(/INSERT INTO health_assessment_activities/));
  assert.ok(idx(/INSERT INTO health_assessment_activities/) < idx(/^COMMIT$/));

  // History entry: completed, linked to the task.
  const hist = find(calls, /INSERT INTO health_assessment_activities/);
  assert.equal(hist.params[8], "completed");
  assert.equal(hist.params[4], "t1");
  assert.equal(hist.params[7], "Maria Santos");

  // 11. ONE Owner notification, carrying the task — no separate taskCompleted.
  const notes = all(calls, /INSERT INTO notifications/);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].params[0], "healthAssessmentCreated");
  assert.equal(notes[0].params[5], "t1"); // task_id
  assert.equal(notes[0].params[6], "a1"); // health_assessment_id
  const data = JSON.parse(notes[0].params[7]);
  assert.equal(data.caretakerName, "Maria Santos");
  assert.equal(data.sowNumber, "AYUN");
  assert.equal(data.taskTitle, "Health Assessment - AYUN");
});

test("5. a caretaker who is NOT the task's assignee cannot complete it (404, nothing written)", async () => {
  const calls = stubDb(completionRoutes({ ...HA_TASK, assigned_to: "c2" }));
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: ACTION } }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(touches(calls, /INSERT|UPDATE/), false);
});

test("4. the task's own sow only — a task for another sow can't be completed with this assessment", async () => {
  const calls = stubDb(completionRoutes({ ...HA_TASK, sow_id: "s9" }));
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: ACTION } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(touches(calls, /INSERT|UPDATE/), false);
});

test("20. sow reassigned before completion: the old caretaker can't complete it through the task (404)", async () => {
  const calls = stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/FROM breedings WHERE id = \$1/, { rows: [BREEDING_ROW] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c2" }] }],
  ]);
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: ACTION } }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(touches(calls, /INSERT|UPDATE/), false);
});

test("an already-completed task can't be completed again (409)", async () => {
  const calls = stubDb(completionRoutes({ ...HA_TASK, completed: true }));
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: ACTION } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(touches(calls, /INSERT INTO health_assessments/), false);
});

test("lost race (task completed meanwhile): the assessment is rolled back too — no half-completed state", async () => {
  const calls = stubDb(completionRoutes(HA_TASK, [[/UPDATE tasks SET completed = true/, { rowCount: 0 }]]));
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: ACTION } }, res);
  assert.equal(res.statusCode, 409);
  assert.ok(touches(calls, /^ROLLBACK$/));
  assert.equal(touches(calls, /^COMMIT$/), false);
  assert.equal(all(calls, /INSERT INTO notifications/).length, 0);
});

test("a failed assessment save leaves the task pending (rollback, task never updated, no notification)", async () => {
  const calls = stubDb(completionRoutes(HA_TASK, [[/INSERT INTO health_assessments/, new Error("db down")]]));
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: ACTION } }, res);
  assert.equal(res.statusCode, 500);
  assert.ok(touches(calls, /^ROLLBACK$/));
  assert.equal(touches(calls, /UPDATE tasks/), false);
  assert.equal(all(calls, /INSERT INTO notifications/).length, 0);
});

test("10. the Owner sees the completed assessment (current list) and its task in History", async () => {
  let calls = stubDb([[/FROM health_assessments/, { rows: [ASSESSMENT_ROW] }]]);
  let res = makeRes();
  await listAssessments({ ...OWNER_REQ }, res);
  assert.equal(res.body.assessments[0].taskId, "t1");
  assert.equal(res.body.assessments[0].submittedByName, "Maria Santos");
  assert.match(calls[0].sql, /undone_at IS NULL/);

  calls = stubDb([
    [/FROM breedings WHERE id = \$1/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }],
    [/LEFT JOIN tasks t/, {
      rows: [{
        ...ASSESSMENT_ROW,
        task_title: "Health Assessment - AYUN",
        task_created_at: TASK_CREATED_AT,
        task_due_date: "2026-10-08",
        task_due_time: "14:00",
        task_created_by_name: "Kurt",
        task_assigned_to_name: "Maria Santos",
        task_assigned_to: "c1",
        task_assigned_to_uid: "ct-uid-1",
      }],
    }],
    [/FROM health_assessment_activities/, { rows: [{ health_assessment_id: "a1", action: "completed", actor_name: "Maria Santos", created_at: ASSESSMENT_ROW.created_at }] }],
  ]);
  res = makeRes();
  await getAssessmentHistory({ ...OWNER_REQ, query: { breedingId: "b1" } }, res);
  assert.equal(res.statusCode, 200);
  const [entry] = res.body.history;
  assert.equal(entry.completedByName, "Maria Santos");
  assert.equal(entry.completedAt, "2026-10-08T06:35:00.000Z");
  assert.deepEqual(entry.task, {
    id: "t1",
    title: "Health Assessment - AYUN",
    createdAt: "2026-10-08T05:00:00.000Z",
    createdByName: "Kurt",
    assignedToName: "Maria Santos",
    assignedTo: "c1",
    assignedToUid: "ct-uid-1",
    dueDate: "2026-10-08",
    dueTime: "14:00",
  });
});

// ── 12–17. Undo / re-completion / edit ───────────────────────────────────

const undoRoutes = (sowOwner = "c1", completedTask = { ...HA_TASK, completed: true, completed_by: "ct-uid-1", completed_at: ASSESSMENT_ROW.created_at }) => [
  [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
  [/SELECT [\s\S]* FROM tasks WHERE id = \$1/, { rows: [completedTask] }],
  [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: sowOwner }] }],
  [/FROM health_assessments\s+WHERE task_id = \$1/, { rows: [ASSESSMENT_ROW] }],
  [/UPDATE tasks SET completed = false/, { rows: [{ ...HA_TASK, completed: false }] }],
];

test("12–14. Undo on the task: task → pending, assessment → undone (never deleted), 'undone' appended — one transaction", async () => {
  const calls = stubDb(undoRoutes());
  const res = makeRes();
  await reopenMyTask({ ...MARIA(), params: { id: "t1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.task.completed, false);

  // 13. assessment flagged undone, with who/when.
  const undone = find(calls, /UPDATE health_assessments\s+SET undone_at = now\(\)/);
  assert.deepEqual(undone.params, ["a1", "ct-uid-1", "Maria Santos"]);
  // 14. nothing deleted — neither the assessment nor any history.
  assert.equal(touches(calls, /DELETE/), false);
  assert.equal(touches(calls, /UPDATE health_assessment_activities/), false);
  const hist = find(calls, /INSERT INTO health_assessment_activities/);
  assert.equal(hist.params[8], "undone");
  assert.equal(hist.params[4], "t1");
  // 12. task reopened; created_at / due date untouched.
  const reopen = find(calls, /UPDATE tasks SET completed = false/);
  assert.doesNotMatch(reopen.sql.split("RETURNING")[0], /created_at|due_date|due_time/);

  const idx = (re) => calls.findIndex((c) => re.test(c.sql));
  assert.ok(idx(/^BEGIN$/) < idx(/SET undone_at/) && idx(/UPDATE tasks SET completed = false/) < idx(/^COMMIT$/));

  // Existing task-undo convention: one taskReopened notification to the Owner.
  const notes = all(calls, /INSERT INTO notifications/);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].params[0], "taskReopened");
});

test("Undo is blocked once the sow is no longer assigned to this caretaker (403, nothing changed)", async () => {
  const calls = stubDb(undoRoutes("c2"));
  const res = makeRes();
  await reopenMyTask({ ...MARIA(), params: { id: "t1" } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(touches(calls, /UPDATE/), false);
});

test("current state after Undo: current assessment lists exclude undone assessments", async () => {
  const calls = stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/FROM health_assessments/, { rows: [] }],
  ]);
  await getMyHealthAssessments(MARIA(), makeRes());
  assert.match(find(calls, /FROM health_assessments/).sql, /undone_at IS NULL/);
});

test("15. re-completion after Undo: the same (pending again) task is completed by a NEW assessment", async () => {
  const calls = stubDb(completionRoutes({ ...HA_TASK, completed: false }, [
    [/INSERT INTO health_assessments/, (sql, params) => ({ rows: [{ ...ASSESSMENT_ROW, id: "a2", task_id: params[22] }] })],
  ]));
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: ACTION } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.assessment.id, "a2");
  assert.equal(res.body.completedTaskId, "t1");
  assert.ok(touches(calls, /UPDATE tasks SET completed = true/));
});

test("16. editing a completed assessment does NOT reopen its task; an 'updated' entry is recorded", async () => {
  const calls = stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/FROM health_assessments WHERE id = \$1/, { rows: [ASSESSMENT_ROW] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
    [/UPDATE health_assessments SET/, { rows: [{ ...ASSESSMENT_ROW, movement: "difficulty-walking", risk_level: "medium" }] }],
  ]);
  const res = makeRes();
  await updateMyAssessment({ ...MARIA(), params: { id: "a1" }, body: { movement: "difficulty-walking" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(touches(calls, /UPDATE tasks/), false);
  const hist = find(calls, /INSERT INTO health_assessment_activities/);
  assert.equal(hist.params[8], "updated");
  assert.equal(hist.params[4], "t1"); // still tied to its task
});

test("an UNDONE assessment can't be edited (409)", async () => {
  const calls = stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/FROM health_assessments WHERE id = \$1/, { rows: [{ ...ASSESSMENT_ROW, undone_at: new Date() }] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
  ]);
  const res = makeRes();
  await updateMyAssessment({ ...MARIA(), params: { id: "a1" }, body: { movement: "difficulty-walking" } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(touches(calls, /UPDATE|INSERT/), false);
});

test("17. History keeps the full sequence: completed → undone (flagged, still listed) → re-completed", async () => {
  const undoneRow = {
    ...ASSESSMENT_ROW,
    undone_at: new Date("2026-10-08T08:20:00.000Z"),
    undone_by_name: "Maria Santos",
    task_title: "Health Assessment - AYUN",
    task_created_at: TASK_CREATED_AT,
    task_created_by_name: "Kurt",
    task_assigned_to_name: "Maria Santos",
  };
  const redoneRow = { ...undoneRow, id: "a2", undone_at: null, undone_by_name: null, created_at: new Date("2026-10-08T09:10:00.000Z") };
  const calls = stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/FROM breedings WHERE id = \$1/, { rows: [BREEDING_ROW] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
    [/LEFT JOIN tasks t/, { rows: [redoneRow, undoneRow] }],
    [/FROM health_assessment_activities/, {
      rows: [
        { health_assessment_id: "a1", action: "completed", actor_name: "Maria Santos", created_at: new Date("2026-10-08T06:35:00.000Z") },
        { health_assessment_id: "a1", action: "updated", actor_name: "Maria Santos", created_at: new Date("2026-10-08T07:00:00.000Z") },
        { health_assessment_id: "a1", action: "undone", actor_name: "Maria Santos", created_at: new Date("2026-10-08T08:20:00.000Z") },
        { health_assessment_id: "a2", action: "completed", actor_name: "Maria Santos", created_at: new Date("2026-10-08T09:10:00.000Z") },
      ],
    }],
  ]);
  const res = makeRes();
  await getMyAssessmentHistory({ ...MARIA(), query: { breedingId: "b1" } }, res);
  assert.equal(res.statusCode, 200);
  const [current, undone] = res.body.history;
  assert.equal(current.undone, false);
  assert.deepEqual(current.activities.map((a) => a.action), ["completed"]);
  assert.equal(undone.undone, true);
  assert.equal(undone.undoneByName, "Maria Santos");
  assert.deepEqual(undone.activities.map((a) => a.action), ["completed", "updated", "undone"]);
  // History read never filters out undone assessments.
  assert.doesNotMatch(find(calls, /LEFT JOIN tasks t/).sql, /undone_at IS NULL/);
});

test("History is assignment-scoped for caretakers (404 for an unassigned sow)", async () => {
  stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/FROM breedings WHERE id = \$1/, { rows: [BREEDING_ROW] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c2" }] }],
  ]);
  const res = makeRes();
  await getMyAssessmentHistory({ ...MARIA(), query: { breedingId: "b1" } }, res);
  assert.equal(res.statusCode, 404);
});

test("serializeHistoryEntry — a normal (non-task) assessment has task: null", () => {
  const entry = serializeHistoryEntry({ ...ASSESSMENT_ROW, task_id: null }, []);
  assert.equal(entry.task, null);
  assert.deepEqual(entry.activities, []);
});

// ── 20. Normal tasks unchanged ───────────────────────────────────────────

test("20. a Health Assessment task can't be ticked complete (409); it completes only through the assessment", async () => {
  const calls = stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/SELECT [\s\S]* FROM tasks WHERE id = \$1/, { rows: [HA_TASK] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
  ]);
  const res = makeRes();
  await completeMyTask({ ...MARIA(), params: { id: "t1" }, body: {} }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.reason, "HEALTH_ASSESSMENT_TASK");
  assert.equal(touches(calls, /UPDATE/), false);
});

test("20. normal tasks: tick completes with taskCompleted; undo reopens without touching any assessment", async () => {
  let calls = stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/SELECT [\s\S]* FROM tasks WHERE id = \$1/, { rows: [NORMAL_TASK] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
    [/UPDATE tasks SET completed = true/, { rows: [{ ...NORMAL_TASK, completed: true, completed_by: "ct-uid-1" }] }],
  ]);
  let res = makeRes();
  await completeMyTask({ ...MARIA(), params: { id: "t2" }, body: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(find(calls, /INSERT INTO notifications/).params[0], "taskCompleted");
  assert.equal(touches(calls, /health_assessments|health_assessment_activities/), false);

  calls = stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
    [/SELECT [\s\S]* FROM tasks WHERE id = \$1/, { rows: [{ ...NORMAL_TASK, completed: true, completed_by: "ct-uid-1" }] }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
    [/UPDATE tasks SET completed = false/, { rows: [NORMAL_TASK] }],
  ]);
  res = makeRes();
  await reopenMyTask({ ...MARIA(), params: { id: "t2" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(touches(calls, /health_assessments|health_assessment_activities/), false);
  assert.equal(touches(calls, /^BEGIN$/), false);
});

// ── Action Taken is OPTIONAL on submission (a View Assessment follow-up) ─

for (const [label, actionTaken] of [["missing", undefined], ["null", null], ["empty", ""], ["whitespace-only", "   "]]) {
  test(`a task's assessment with ${label} Action Taken still submits and completes the task`, async () => {
    const calls = stubDb(completionRoutes());
    const res = makeRes();
    await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.completedTaskId, "t1");
    const insert = find(calls, /INSERT INTO health_assessments/);
    assert.equal(insert.params[16], ""); // not recorded yet
    assert.match(insert.sql, /CASE WHEN \$17 <> '' THEN now\(\) END/); // so no Action Taken time either
    assert.ok(touches(calls, /UPDATE tasks SET completed = true/));
  });
}

test("an Action Taken sent with the submission is still saved, stamped with who recorded it", async () => {
  const calls = stubDb(completionRoutes());
  await createMyAssessment(
    { ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: `  ${ACTION}  ` } },
    makeRes()
  );
  const insert = find(calls, /INSERT INTO health_assessments/);
  assert.equal(insert.params[16], ACTION);
  assert.ok(insert.params[17].startsWith("Maria Santos"));
});

test("a normal (non-task) Caretaker assessment saves without Action Taken and touches no task", async () => {
  const calls = stubDb(assignedRoutes([
    [/INSERT INTO health_assessments/, { rows: [{ ...ASSESSMENT_ROW, task_id: null, action_taken: "" }] }],
  ]));
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", ...VALID_FORM } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(touches(calls, /UPDATE tasks/), false);
});

test("old assessments saved without Action Taken stay valid and viewable (not recorded yet)", async () => {
  stubDb([[/FROM health_assessments/, { rows: [{ ...ASSESSMENT_ROW, action_taken: "", action_taken_by: "", action_taken_at: null }] }]]);
  const res = makeRes();
  await listAssessments({ ...OWNER_REQ }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.assessments[0].actionTaken, "");
  assert.equal(res.body.assessments[0].actionTakenAt, null);
});

const editRoutes = (row = ASSESSMENT_ROW, updated = row) => [
  [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
  [/FROM health_assessments WHERE id = \$1/, { rows: [row] }],
  [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
  [/UPDATE health_assessments SET/, { rows: [updated] }],
];

test("adding Action Taken later (from View Assessment): saved + timestamped; task untouched; History 'action_updated'", async () => {
  const before = { ...ASSESSMENT_ROW, action_taken: "", action_taken_at: null };
  const savedAt = new Date("2026-10-08T01:30:00.000Z");
  const after = { ...before, action_taken: ACTION, action_taken_by: "Maria Santos • Caretaker", action_taken_at: savedAt };
  const calls = stubDb(editRoutes(before, after));
  const res = makeRes();
  await updateMyAssessment({ ...MARIA(), params: { id: "a1" }, body: { actionTaken: ACTION } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.assessment.actionTaken, ACTION);
  assert.equal(res.body.assessment.actionTakenAt, savedAt.toISOString());
  const update = find(calls, /UPDATE health_assessments SET/);
  assert.match(update.sql.split("RETURNING")[0], /action_taken_at = now\(\)/);
  assert.doesNotMatch(update.sql.split("RETURNING")[0], /created_at|undone_at/); // completion time never changes
  // The task stays completed; its completion time is never written.
  assert.equal(touches(calls, /UPDATE tasks|INSERT INTO tasks/), false);
  assert.equal(find(calls, /INSERT INTO health_assessment_activities/).params[8], "action_updated");
});

test("editing Action Taken: updated text + new time, task stays completed", async () => {
  const before = { ...ASSESSMENT_ROW, action_taken: "Checked temperature.", action_taken_at: new Date() };
  const after = { ...before, action_taken: "Checked temperature and informed the Owner." };
  const calls = stubDb(editRoutes(before, after));
  const res = makeRes();
  await updateMyAssessment(
    { ...MARIA(), params: { id: "a1" }, body: { actionTaken: "Checked temperature and informed the Owner." } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.match(find(calls, /UPDATE health_assessments SET/).sql.split("RETURNING")[0], /action_taken_at = now\(\)/);
  assert.equal(touches(calls, /UPDATE tasks/), false);
  assert.equal(find(calls, /INSERT INTO health_assessment_activities/).params[8], "action_updated");
});

test("re-saving the same Action Taken keeps its time (no new stamp, no history entry)", async () => {
  const before = { ...ASSESSMENT_ROW, action_taken: ACTION, action_taken_at: new Date() };
  const calls = stubDb(editRoutes(before));
  await updateMyAssessment({ ...MARIA(), params: { id: "a1" }, body: { actionTaken: ACTION } }, makeRes());
  assert.doesNotMatch(find(calls, /UPDATE health_assessments SET/).sql.split("RETURNING")[0], /action_taken_at/);
  assert.equal(touches(calls, /INSERT INTO health_assessment_activities/), false);
});

test("an edit that changes the checklist too is still a 'Health Assessment Updated' entry", async () => {
  const calls = stubDb(editRoutes({ ...ASSESSMENT_ROW, action_taken: "" }));
  await updateMyAssessment(
    { ...MARIA(), params: { id: "a1" }, body: { movement: "difficulty-walking", actionTaken: ACTION } },
    makeRes()
  );
  assert.equal(find(calls, /INSERT INTO health_assessment_activities/).params[8], "updated");
});

test("Undo never touches the assessment's Action Taken — it stays in History with the undone assessment", async () => {
  const calls = stubDb(undoRoutes());
  await reopenMyTask({ ...MARIA(), params: { id: "t1" } }, makeRes());
  const undone = find(calls, /SET undone_at = now\(\)/);
  assert.doesNotMatch(undone.sql, /action_taken/);
  assert.equal(touches(calls, /DELETE/), false);
});

test("re-completion after Undo works without Action Taken; it can be added afterwards on the NEW assessment", async () => {
  let calls = stubDb(completionRoutes({ ...HA_TASK, completed: false }, [
    [/INSERT INTO health_assessments/, (sql, params) => ({ rows: [{ ...ASSESSMENT_ROW, id: "a2", action_taken: "", task_id: params[22] }] })],
  ]));
  const res = makeRes();
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.assessment.id, "a2");
  assert.ok(touches(calls, /UPDATE tasks SET completed = true/));

  const fresh = { ...ASSESSMENT_ROW, id: "a2", action_taken: "" };
  calls = stubDb(editRoutes(fresh, { ...fresh, action_taken: "Rechecked: eating again." }));
  const edit = makeRes();
  await updateMyAssessment({ ...MARIA(), params: { id: "a2" }, body: { actionTaken: "Rechecked: eating again." } }, edit);
  assert.equal(edit.statusCode, 200);
  assert.equal(find(calls, /UPDATE health_assessments SET/).params.at(-1), "a2");
  assert.equal(touches(calls, /UPDATE tasks/), false);
  assert.equal(find(calls, /INSERT INTO health_assessment_activities/).params[8], "action_updated");
});

test("isActionTakenOnlyEdit", () => {
  const row = { ...ASSESSMENT_ROW, action_taken: "A", notes: "" };
  assert.equal(isActionTakenOnlyEdit({ actionTaken: "B" }, row), true);
  assert.equal(isActionTakenOnlyEdit({ actionTaken: " A " }, row), false); // unchanged
  assert.equal(isActionTakenOnlyEdit({ actionTaken: "B", movement: "difficulty-walking" }, row), false);
  assert.equal(isActionTakenOnlyEdit({ actionTaken: "B", notes: "x" }, row), false);
  assert.equal(isActionTakenOnlyEdit({ actionTaken: "B", photos: [] }, row), false);
  assert.equal(isActionTakenOnlyEdit({ movement: "difficulty-walking" }, row), false);
});

test("a task's assessment is a NEW record — any previous assessment of the sow is never updated or deleted", async () => {
  const calls = stubDb(completionRoutes());
  await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", taskId: "t1", ...VALID_FORM, actionTaken: ACTION } }, makeRes());
  assert.equal(all(calls, /INSERT INTO health_assessments/).length, 1);
  assert.equal(touches(calls, /UPDATE health_assessments|DELETE FROM health_assessments/), false);
});

// ── Owner: "Do Assessment" completes the task; the tick can't ───────────

const {
  completeTask: ownerCompleteTask,
  reopenTask: ownerReopenTask,
} = require("../src/controllers/taskController");
const { createAssessment: ownerCreateAssessment } = require("../src/controllers/healthAssessmentController");

test("Owner: doing the assessment from the task completes it in ONE transaction; the caretaker is told the Owner did it", async () => {
  const calls = stubDb([
    [/FROM breedings WHERE id = \$1/, { rows: [BREEDING_ROW] }],
    [/FROM tasks WHERE id = \$1/, { rows: [HA_TASK] }],
    [/INSERT INTO health_assessments/, (sql, params) => ({ rows: [{ ...ASSESSMENT_ROW, submitted_by: "owner-1", task_id: params[22] }] })],
    [/UPDATE tasks SET completed = true/, { rowCount: 1 }],
    [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
  ]);
  const res = makeRes();
  await ownerCreateAssessment({ ...OWNER_REQ, body: { breedingId: "b1", taskId: "t1", ...VALID_FORM } }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.completedTaskId, "t1");
  assert.equal(find(calls, /INSERT INTO health_assessments/).params[22], "t1");
  const complete = find(calls, /UPDATE tasks SET completed = true/);
  // Completed by the Owner: completed_by NULL (the tasks convention), so it
  // shows as the Owner's and the Owner can undo it.
  assert.match(complete.sql, /completed_by = NULL/);
  assert.deepEqual(complete.params, ["t1"]);
  const idx = (re) => calls.findIndex((c) => re.test(c.sql));
  assert.ok(idx(/^BEGIN$/) < idx(/INSERT INTO health_assessments/));
  assert.ok(idx(/UPDATE tasks SET completed = true/) < idx(/^COMMIT$/));

  // ONE caretaker notification: the Owner completed your task (not a second
  // "assessment created" for the same person).
  const notes = all(calls, /INSERT INTO notifications/);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].params[0], "taskCompletedByOwner");
  // Says the Owner did the assessment (not just ticked it), and for which sow.
  const data = JSON.parse(notes[0].params[notes[0].params.length - 1]);
  assert.equal(data.viaAssessment, true);
  assert.equal(data.sowNumber, "AYUN");
});

test("Owner: a task for another sow, or one already done, can't be completed with this assessment", async () => {
  stubDb([
    [/FROM breedings WHERE id = \$1/, { rows: [BREEDING_ROW] }],
    [/FROM tasks WHERE id = \$1/, { rows: [{ ...HA_TASK, sow_id: "s9" }] }],
  ]);
  let res = makeRes();
  await ownerCreateAssessment({ ...OWNER_REQ, body: { breedingId: "b1", taskId: "t1", ...VALID_FORM } }, res);
  assert.equal(res.statusCode, 400);

  const calls = stubDb([
    [/FROM breedings WHERE id = \$1/, { rows: [BREEDING_ROW] }],
    [/FROM tasks WHERE id = \$1/, { rows: [{ ...HA_TASK, completed: true }] }],
  ]);
  res = makeRes();
  await ownerCreateAssessment({ ...OWNER_REQ, body: { breedingId: "b1", taskId: "t1", ...VALID_FORM } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(touches(calls, /INSERT INTO health_assessments/), false);
});

test("Owner: a Health Assessment task can't be ticked done (409) — never done without an assessment", async () => {
  const calls = stubDb([[/FROM tasks WHERE id = \$1/, { rows: [HA_TASK] }]]);
  const res = makeRes();
  await ownerCompleteTask({ ...OWNER_REQ, params: { id: "t1" }, body: {} }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.reason, "HEALTH_ASSESSMENT_TASK");
  assert.equal(touches(calls, /UPDATE/), false);
});

test("Owner: Undo on a task they completed undoes its assessment too (one transaction, nothing deleted)", async () => {
  const calls = stubDb([
    // Completed by the Owner (completed_by NULL).
    [/FROM tasks WHERE id = \$1/, { rows: [{ ...HA_TASK, completed: true, completed_by: null }] }],
    [/FROM health_assessments\s+WHERE task_id = \$1/, { rows: [ASSESSMENT_ROW] }],
    [/UPDATE tasks SET completed = false/, { rows: [{ ...HA_TASK, completed: false }] }],
  ]);
  const res = makeRes();
  await ownerReopenTask({ ...OWNER_REQ, params: { id: "t1" } }, res);

  assert.equal(res.statusCode, 200);
  const undone = find(calls, /UPDATE health_assessments\s+SET undone_at = now\(\)/);
  assert.deepEqual(undone.params, ["a1", "owner-1", "Kurt"]);
  assert.equal(touches(calls, /DELETE/), false);
  const idx = (re) => calls.findIndex((c) => re.test(c.sql));
  assert.ok(idx(/^BEGIN$/) < idx(/SET undone_at/) && idx(/UPDATE tasks SET completed = false/) < idx(/^COMMIT$/));
});

test("Owner: a task completed by their assessment shows as the Owner's (so their Undo is offered)", async () => {
  const { resolveCompletedByIdentity } = require("../src/controllers/taskController");
  // The row the Owner's "Do Assessment" leaves behind.
  const done = { ...HA_TASK, completed: true, completed_by: null };
  assert.deepEqual(resolveCompletedByIdentity(done), { uid: "owner-1", role: "owner" });
});

test("a task whose completed_by is the Owner's own uid counts as the Owner's (their Undo is offered)", () => {
  const { resolveCompletedByIdentity, canReopenTask } = require("../src/controllers/taskController");
  const done = { ...HA_TASK, completed: true, completed_by: "owner-1" };
  assert.deepEqual(resolveCompletedByIdentity(done), { uid: "owner-1", role: "owner" });
  // A caretaker's completion stays theirs.
  assert.equal(resolveCompletedByIdentity({ ...done, completed_by: "ct-uid-1" }).role, "caretaker");
  if (canReopenTask) assert.equal(canReopenTask(done, "owner-1"), true);
});

// ── After farrowing (until weaning) ─────────────────────────────────────

const { manilaToday } = require("../src/utils/gestation");
const { addDays } = require("../src/utils/vaccinationRules");
const FARROWED = (daysAgo) => [
  { id: "b1", completed: true, pregnancy_status: "confirmed", farrowing_date: addDays(manilaToday(), -daysAgo) },
];
const withStage = async (breedings, fn) => {
  const saved = stageLoader.loadSowBreedings;
  stageLoader.loadSowBreedings = async () => breedings;
  try {
    await fn();
  } finally {
    stageLoader.loadSowBreedings = saved;
  }
};

test("After Farrowing: a caretaker can assess her during lactation (until weaning)", async () => {
  await withStage(FARROWED(10), async () => {
    stubDb([
      [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
      [/FROM breedings WHERE id = \$1/, { rows: [{ ...BREEDING_ROW, completed: true }] }],
      [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
      [/INSERT INTO health_assessments/, { rows: [{ ...ASSESSMENT_ROW, task_id: null }] }],
    ]);
    const res = makeRes();
    await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", ...VALID_FORM } }, res);
    assert.equal(res.statusCode, 201);
  });
});

test("After weaning: no more assessments for that cycle (409)", async () => {
  await withStage(FARROWED(60), async () => {
    const calls = stubDb([
      [/FROM caretakers WHERE caretaker_uid/, { rows: [CARETAKER_ROW] }],
      [/FROM breedings WHERE id = \$1/, { rows: [{ ...BREEDING_ROW, completed: true }] }],
      [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
    ]);
    const res = makeRes();
    await createMyAssessment({ ...MARIA(), body: { breedingId: "b1", ...VALID_FORM } }, res);
    assert.equal(res.statusCode, 409);
    assert.match(res.body.message, /after farrowing until weaning/);
    assert.equal(touches(calls, /INSERT INTO health_assessments/), false);
  });
});

test("Health Assessment task: any stage now — but an archived sow is refused (400)", async () => {
  await withStage([], async () => {
    const calls = stubDb([
      [/SELECT archived FROM sows/, { rows: [{ archived: true }] }],
      [/SELECT farm_id, owner_id FROM sows/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }],
      [/SELECT farm_id, owner_id, status FROM caretakers/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }],
      [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
    ]);
    const res = makeRes();
    await createTask(
      {
        ...OWNER_REQ,
        body: {
          title: "Health Assessment - AYUN",
          category: "health-monitoring",
          sowId: "s1",
          assignedTo: "c1",
          dueDate: "2026-10-08",
          dueTime: "14:00",
          action: "health_assessment",
        },
      },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.equal(touches(calls, /INSERT INTO tasks/), false);
  });
});

test("Health Assessment task for an Open sow (weaned): allowed", async () => {
  await withStage(FARROWED(60), async () => {
    const calls = stubDb([
      [/SELECT farm_id, owner_id FROM sows/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }],
      [/SELECT farm_id, owner_id, status FROM caretakers/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }],
      [/SELECT assigned_to FROM sows/, { rows: [{ assigned_to: "c1" }] }],
      [/INSERT INTO tasks/, { rows: [{ ...HA_TASK }] }],
    ]);
    const res = makeRes();
    await createTask(
      {
        ...OWNER_REQ,
        body: {
          title: "Health Assessment - AYUN",
          category: "health-monitoring",
          sowId: "s1",
          assignedTo: "c1",
          dueDate: "2026-10-08",
          dueTime: "14:00",
          action: "health_assessment",
        },
      },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.ok(touches(calls, /INSERT INTO tasks/));
  });
});

test("a Health Assessment task whose sow was archived: the Owner can close it", async () => {
  await withStage(FARROWED(60), async () => {
    const calls = stubDb([
      [/SELECT archived FROM sows/, { rows: [{ archived: true }] }],
      [/FROM tasks WHERE id = \$1/, { rows: [HA_TASK] }],
      [/UPDATE tasks SET completed = true/, { rows: [{ ...HA_TASK, completed: true }] }],
    ]);
    const res = makeRes();
    await ownerCompleteTask({ ...OWNER_REQ, params: { id: "t1" }, body: {} }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(touches(calls, /UPDATE tasks SET completed = true/));
  });
});
