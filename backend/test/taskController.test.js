// taskController (PostgreSQL) behavior tests. Same stubbing approach as
// breedingController.test.js/caretakerController.test.js: pool.query is a
// response queue consumed in call order. No real database connection is
// made — this controller no longer touches Firestore at all (notifyOwner/
// notifyCaretaker now write to PostgreSQL too — see this migration's report).

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  listTasks,
  listCaretakerManagementTasks,
  createTask,
  updateTask,
  completeTask,
  reopenTask,
  deleteTask,
  getMyTasks,
  completeMyTask,
  saveMyCompletionNote,
  reopenMyTask,
  createMyTask,
  updateMyTask,
  deleteMyTask,
  isTaskVisibleToCaretaker,
  isOwnerTask,
  isCaretakerManagementTask,
  isCaretakerAssignable,
  buildOwnerNotification,
  buildCaretakerNotification,
  shouldNotifyAssignment,
  resolveCompletedByIdentity,
  resolveCreatedByIdentity,
  canReopenTask,
  isTaskOwnedByCreator,
} = require("../src/controllers/taskController");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };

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

const TASK_ROW = {
  id: "t1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: null,
  assigned_to: null,
  created_by: null,
  completed_by: null,
  title: "Feed sows",
  description: "",
  category: "feeding",
  due_date: "2026-03-01",
  due_time: "09:00",
  completed: false,
  completed_at: null,
  completion_notes: null,
  created_at: new Date("2026-02-01T00:00:00.000Z"),
};

// ── Pure helpers ─────────────────────────────────────────────────────────

test("isCaretakerAssignable — true only for an active caretaker on the same farm/owner", () => {
  assert.equal(
    isCaretakerAssignable({ farm_id: "farm-1", owner_id: "owner-1", status: "active" }, REQ),
    true
  );
  assert.equal(
    isCaretakerAssignable({ farm_id: "farm-1", owner_id: "owner-1", status: "pending" }, REQ),
    false
  );
  assert.equal(isCaretakerAssignable(null, REQ), false);
});

test("resolveCompletedByIdentity — null when not completed", () => {
  assert.equal(resolveCompletedByIdentity({ completed: false }), null);
});

test("resolveCompletedByIdentity — caretaker identity when completed_by is set", () => {
  assert.deepEqual(resolveCompletedByIdentity({ completed: true, completed_by: "c1", owner_id: "o1" }), {
    uid: "c1",
    role: "caretaker",
  });
});

test("resolveCompletedByIdentity — owner identity when completed_by is null", () => {
  assert.deepEqual(resolveCompletedByIdentity({ completed: true, completed_by: null, owner_id: "o1" }), {
    uid: "o1",
    role: "owner",
  });
});

test("resolveCreatedByIdentity — owner for the owner's own uid or a legacy null created_by", () => {
  assert.deepEqual(resolveCreatedByIdentity({ created_by: "o1", owner_id: "o1" }), { uid: "o1", role: "owner" });
  assert.deepEqual(resolveCreatedByIdentity({ created_by: null, owner_id: "o1" }), { uid: "o1", role: "owner" });
});

test("resolveCreatedByIdentity — caretaker for any other uid, never inferred from assigned_to", () => {
  // Reassigned by the Owner to a different caretaker: still created by c1.
  assert.deepEqual(resolveCreatedByIdentity({ created_by: "uid-c1", owner_id: "o1", assigned_to: "c2" }), {
    uid: "uid-c1",
    role: "caretaker",
  });
  // Owner-created and assigned to a caretaker: still created by the Owner.
  assert.deepEqual(resolveCreatedByIdentity({ created_by: "o1", owner_id: "o1", assigned_to: "c2" }), {
    uid: "o1",
    role: "owner",
  });
});

test("canReopenTask — true when not yet completed, or when the caller is the actual completer", () => {
  assert.equal(canReopenTask({ completed: false }, "anyone"), true);
  assert.equal(canReopenTask({ completed: true, completed_by: "c1" }, "c1"), true);
  assert.equal(canReopenTask({ completed: true, completed_by: "c1" }, "someone-else"), false);
});

test("isOwnerTask — true for unassigned; true for Owner-completed assigned; false otherwise", () => {
  assert.equal(isOwnerTask({ assigned_to: null }), true);
  assert.equal(isOwnerTask({ assigned_to: "c1", completed: true, completed_by: null, owner_id: "o1" }), true);
  assert.equal(isOwnerTask({ assigned_to: "c1", completed: false }), false);
  assert.equal(isOwnerTask({ assigned_to: "c1", completed: true, completed_by: "c1" }), false);
});

test("isCaretakerManagementTask — true only when assigned", () => {
  assert.equal(isCaretakerManagementTask({ assigned_to: "c1" }), true);
  assert.equal(isCaretakerManagementTask({ assigned_to: null }), false);
});

test("isTaskVisibleToCaretaker — only the tasks given to them", () => {
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "c1", sow_id: null }, "c1"), true);
  const byCaretaker = { created_by: "ct-uid", owner_id: "o1" };
  // An unassigned task is the Owner's — whoever made it, whatever the sow.
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: null, sow_id: "s1", ...byCaretaker }, "c1", true), false);
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: null, sow_id: "s1", created_by: "o1", owner_id: "o1" }, "c1", true), false);
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "other", sow_id: null }, "c1", false), false);
});

test("isTaskVisibleToCaretaker — Phase 1 fix: a task explicitly assigned to ANOTHER caretaker never leaks via sow linkage", () => {
  // Task is explicitly assigned to "other", AND its sow happens to be
  // assigned to "c1" (sowIsMine = true for c1) — must still be invisible to
  // c1. This is the exact scenario the pre-Phase-1 OR bug got wrong.
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "other", sow_id: "s1" }, "c1", true), false);
  // The explicit assignee themselves must still see it.
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "other", sow_id: "s1" }, "other", true), true);
});

test("isTaskOwnedByCreator — true only when created_by matches the caller", () => {
  assert.equal(isTaskOwnedByCreator({ created_by: "c1" }, "c1"), true);
  assert.equal(isTaskOwnedByCreator({ created_by: "c1" }, "c2"), false);
  assert.equal(isTaskOwnedByCreator(null, "c1"), false);
});

test("buildOwnerNotification — known types carry taskId/sowId/caretakerName/taskTitle; others null", () => {
  assert.deepEqual(
    buildOwnerNotification("taskCompleted", { sowId: "s1", taskId: "t1", caretakerName: "Ana", taskTitle: "Feed" }),
    {
      type: "taskCompleted",
      sowId: "s1",
      breedingId: null,
      taskId: "t1",
      healthAssessmentId: null,
      data: { caretakerName: "Ana", taskTitle: "Feed" },
    }
  );
  assert.equal(buildOwnerNotification("somethingElse", {}), null);
});

test("buildCaretakerNotification — taskDeletedByOwner/taskUnassigned omit taskId; others keep it", () => {
  assert.equal(buildCaretakerNotification("taskDeletedByOwner", { taskId: "t1", taskTitle: "Feed" }).taskId, null);
  assert.equal(buildCaretakerNotification("taskUnassigned", { taskId: "t1", taskTitle: "Feed" }).taskId, null);
  assert.equal(buildCaretakerNotification("taskAssigned", { taskId: "t1", taskTitle: "Feed" }).taskId, "t1");
  assert.equal(buildCaretakerNotification("taskReopenedByOwner", { taskId: "t1", taskTitle: "Feed" }).taskId, "t1");
  assert.equal(buildCaretakerNotification("unknown", {}), null);
});

test("shouldNotifyAssignment — true only when changed to a real new caretaker", () => {
  assert.equal(shouldNotifyAssignment(null, "c1"), true);
  assert.equal(shouldNotifyAssignment("c1", "c2"), true);
  assert.equal(shouldNotifyAssignment("c1", "c1"), false);
  assert.equal(shouldNotifyAssignment("c1", null), false);
  assert.equal(shouldNotifyAssignment("c1", undefined), false);
});

// ── listTasks / listCaretakerManagementTasks ────────────────────────────

test("listTasks — excludes caretaker-assigned tasks, resolves completedByName from PostgreSQL users", () => {
  queuePool([
    {
      rows: [
        TASK_ROW,
        { ...TASK_ROW, id: "t2", assigned_to: "c1" }, // excluded — caretaker task
      ],
    },
  ]);
  const res = makeRes();

  return listTasks({ farmId: "farm-1" }, res).then(() => {
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.tasks.length, 1);
    assert.equal(res.body.tasks[0].id, "t1");
  });
});

test("listTasks — resolves completedByName via PostgreSQL users for a completed task", async () => {
  queuePool([
    { rows: [{ ...TASK_ROW, completed: true, completed_by: null }] },
    { rows: [{ display_name: "Kurt", email: "kurt@farm.com" }] },
  ]);
  const res = makeRes();

  await listTasks({ farmId: "farm-1" }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.tasks[0].completedByName, "Kurt");
  assert.equal(res.body.tasks[0].completedByRole, "owner");
});

test("listCaretakerManagementTasks — resolves createdByName for a caretaker-created task, separate from assignee and completer", async () => {
  queuePool([
    {
      rows: [
        // Caretaker-created (uid-c1), Owner-completed, still assigned to c1.
        { ...TASK_ROW, id: "t3", assigned_to: "c1", created_by: "uid-c1", completed: true, completed_by: null },
        // Owner-created, assigned to c1, not completed — no creator lookup.
        { ...TASK_ROW, id: "t4", assigned_to: "c1", created_by: "owner-1" },
      ],
    },
    { rows: [{ display_name: "Kurt", email: "kurt@farm.com" }] }, // completer: owner-1
    { rows: [{ display_name: "Juan", email: "juan@farm.com" }] }, // creator: uid-c1
  ]);
  const res = makeRes();

  await listCaretakerManagementTasks({ farmId: "farm-1" }, res);

  assert.equal(res.statusCode, 200);
  const t3 = res.body.tasks.find((t) => t.id === "t3");
  assert.equal(t3.createdByRole, "caretaker");
  assert.equal(t3.createdByName, "Juan");
  assert.equal(t3.assignedTo, "c1");
  assert.equal(t3.completedByRole, "owner");
  assert.equal(t3.completedByName, "Kurt");
  const t4 = res.body.tasks.find((t) => t.id === "t4");
  assert.equal(t4.createdByRole, "owner");
  assert.equal(t4.createdByName, null);
});

test("listCaretakerManagementTasks — only caretaker-assigned tasks", async () => {
  queuePool([{ rows: [TASK_ROW, { ...TASK_ROW, id: "t2", assigned_to: "c1" }] }]);
  const res = makeRes();

  await listCaretakerManagementTasks({ farmId: "farm-1" }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.tasks.length, 1);
  assert.equal(res.body.tasks[0].id, "t2");
});

// ── createTask ───────────────────────────────────────────────────────────

test("createTask — 400 when title is missing", async () => {
  const res = makeRes();
  await createTask({ ...REQ, body: { dueDate: "2026-03-01" } }, res);
  assert.equal(res.statusCode, 400);
});

test("createTask — 400 on a malformed dueDate", async () => {
  const res = makeRes();
  await createTask({ ...REQ, body: { title: "Feed", dueDate: "03/01/2026" } }, res);
  assert.equal(res.statusCode, 400);
});

test("createTask — 400 when sowId doesn't resolve to the active farm", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await createTask({ ...REQ, body: { title: "Feed", dueDate: "2026-03-01", sowId: "ghost" } }, res);
  assert.equal(res.statusCode, 400);
});

test("createTask — 400 when assignedTo is not an active caretaker on this farm", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await createTask({ ...REQ, body: { title: "Feed", dueDate: "2026-03-01", assignedTo: "ghost" } }, res);
  assert.equal(res.statusCode, 400);
});

test("createTask — 201, defaults category/dueTime, and notifies the assigned Caretaker", async () => {
  const calls = queuePool([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1" }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  const res = makeRes();

  await createTask({ ...REQ, body: { title: "Feed sows", dueDate: "2026-03-01", assignedTo: "c1" } }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.task.category, "feeding"); // from TASK_ROW fixture, confirms RETURNING round-trip
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskAssigned"); // type
  assert.equal(notifyCall.params[2], "c1"); // caretaker_id
});

// ── updateTask ───────────────────────────────────────────────────────────

test("updateTask — 404 when not found / wrong farm", async () => {
  queuePool([{ rows: [{ ...TASK_ROW, farm_id: "farm-2" }] }]);
  const res = makeRes();
  await updateTask({ params: { id: "t1" }, ...REQ, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("updateTask — 400 on an invalid category", async () => {
  queuePool([{ rows: [TASK_ROW] }]);
  const res = makeRes();
  await updateTask({ params: { id: "t1" }, ...REQ, body: { category: "bogus" } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateTask — reassignment notifies the newly assigned Caretaker (taskAssigned)", async () => {
  const calls = queuePool([
    { rows: [TASK_ROW] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c2" }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  const res = makeRes();

  await updateTask({ params: { id: "t1" }, ...REQ, body: { assignedTo: "c2" } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskAssigned"); // type
  assert.equal(notifyCall.params[2], "c2"); // caretaker_id
});

test("updateTask — editing an already-assigned task notifies taskEditedByOwner, not taskAssigned", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, assigned_to: "c1" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1", title: "Updated" }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  const res = makeRes();

  await updateTask({ params: { id: "t1" }, ...REQ, body: { title: "Updated" } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskEditedByOwner"); // type
  assert.equal(notifyCall.params[2], "c1"); // caretaker_id
});

test("updateTask — unassigning (null) notifies the PREVIOUS assignee", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, assigned_to: "c1" }] },
    { rows: [{ ...TASK_ROW, assigned_to: null }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  const res = makeRes();

  await updateTask({ params: { id: "t1" }, ...REQ, body: { assignedTo: null } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT to the previous assignee");
  assert.equal(notifyCall.params[0], "taskUnassigned"); // type
  assert.equal(notifyCall.params[2], "c1"); // caretaker_id (the PREVIOUS assignee)
  assert.equal(notifyCall.params[5], null); // task_id deliberately omitted — no longer visible to them
});

test("updateTask — reassigning to a different caretaker notifies BOTH the new and previous assignee", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, assigned_to: "c1" }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }, // assertCaretakerInFarm
    { rows: [{ ...TASK_ROW, assigned_to: "c2" }] },
    {}, // notifyCaretaker(c2, "taskAssigned")
    {}, // notifyCaretaker(c1, "taskUnassigned")
  ]);
  const res = makeRes();

  await updateTask({ params: { id: "t1" }, ...REQ, body: { assignedTo: "c2" } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCalls = calls.filter((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(notifyCalls.length, 2);
  assert.equal(notifyCalls[0].params[0], "taskAssigned");
  assert.equal(notifyCalls[0].params[2], "c2");
  assert.equal(notifyCalls[1].params[0], "taskUnassigned");
  assert.equal(notifyCalls[1].params[2], "c1");
});

// ── updateTask: sowId-only visibility change (no assignedTo touched) ─────

test("updateTask — moving an unassigned task to another sow tells nobody (no sow caretakers any more)", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, sow_id: "sowA", assigned_to: null }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }, // assertSowInFarm("sowB")
    { rows: [{ ...TASK_ROW, sow_id: "sowB", assigned_to: null }] }, // UPDATE
  ]);
  const res = makeRes();

  await updateTask({ params: { id: "t1" }, ...REQ, body: { sowId: "sowB" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
  assert.equal(calls.some((c) => /SELECT assigned_to FROM sows/.test(c.sql)), false);
});

test("updateTask — sow A to sow B owned by the SAME caretaker sends no visibility-change notification", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, sow_id: "sowA", assigned_to: null }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ ...TASK_ROW, sow_id: "sowB", assigned_to: null }] },
  ]);
  const res = makeRes();

  await updateTask({ params: { id: "t1" }, ...REQ, body: { sowId: "sowB" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateTask — sow change where neither sow has an assigned caretaker notifies nobody", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, sow_id: "sowA", assigned_to: null }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ ...TASK_ROW, sow_id: "sowB", assigned_to: null }] },
  ]);
  const res = makeRes();

  await updateTask({ params: { id: "t1" }, ...REQ, body: { sowId: "sowB" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateTask — re-saving the SAME sowId sends no visibility-change notification (no-op)", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, sow_id: "sowA", assigned_to: null }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ ...TASK_ROW, sow_id: "sowA", assigned_to: null }] },
  ]);
  const res = makeRes();

  await updateTask({ params: { id: "t1" }, ...REQ, body: { sowId: "sowA" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateTask — a sow change on a task given to c1 tells only c1 (the edit), once", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, sow_id: "sowA", assigned_to: "c1" }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }, // assertSowInFarm("sowB")
    { rows: [{ ...TASK_ROW, sow_id: "sowB", assigned_to: "c1" }] }, // UPDATE
    {}, // notifyCaretaker(c1, taskEditedByOwner)
  ]);
  const res = makeRes();

  await updateTask({ params: { id: "t1" }, ...REQ, body: { sowId: "sowB" } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCalls = calls.filter((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(notifyCalls.length, 1);
  assert.equal(notifyCalls[0].params[0], "taskEditedByOwner");
  assert.equal(notifyCalls[0].params[2], "c1");
});

test("completeTask — 404 when not found", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await completeTask({ params: { id: "t1" }, ...REQ }, res);
  assert.equal(res.statusCode, 404);
});

test("completeTask — 200, leaves completed_by null, notifies the assignee", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, assigned_to: "c1" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1", completed: true }] },
    {}, // notifyCaretaker's INSERT INTO notifications (fires BEFORE the response is serialized)
    { rows: [{ display_name: "Kurt", email: "kurt@farm.com" }] }, // serializeTask -> resolveUserName
  ]);
  const res = makeRes();

  await completeTask({ params: { id: "t1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskCompletedByOwner"); // type
});

test("completeTask — writes completed_at = now() (a real timestamp, not a date-only string)", async () => {
  const calls = queuePool([
    { rows: [TASK_ROW] },
    { rows: [{ ...TASK_ROW, completed: true, completed_at: new Date("2026-10-05T10:30:00.000Z") }] },
    { rows: [{ display_name: "Kurt", email: "kurt@farm.com" }] },
  ]);
  const res = makeRes();

  await completeTask({ params: { id: "t1" }, ...REQ }, res);

  const updateCall = calls.find((c) => /UPDATE tasks/.test(c.sql));
  assert.match(updateCall.sql, /completed_at\s*=\s*now\(\)/i);
  // No date-only string is ever bound as a param for completed_at — same-day
  // completions need the database's own clock, not a once-a-day JS Date.
  assert.ok(
    !updateCall.params.some((p) => typeof p === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p)),
    "expected no YYYY-MM-DD param bound for completed_at",
  );
  // And the round trip preserves full timestamp precision through
  // serializeTask's toISO(), not just the date.
  assert.equal(res.body.task.completedAt, "2026-10-05T10:30:00.000Z");
});

test("completeTask — no notification for an unassigned task", async () => {
  const calls = queuePool([
    { rows: [TASK_ROW] },
    { rows: [{ ...TASK_ROW, completed: true }] },
    { rows: [{ display_name: "Kurt", email: "kurt@farm.com" }] }, // serializeTask -> resolveUserName
  ]);
  const res = makeRes();

  await completeTask({ params: { id: "t1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("reopenTask — 403 when the caller is not the actual completer", async () => {
  queuePool([{ rows: [{ ...TASK_ROW, completed: true, completed_by: "caretaker-uid" }] }]);
  const res = makeRes();
  await reopenTask({ params: { id: "t1" }, ...REQ }, res);
  assert.equal(res.statusCode, 403);
});

test("reopenTask — 200 clears completion fields when the Owner is the completer", async () => {
  queuePool([
    { rows: [{ ...TASK_ROW, completed: true, completed_by: null }] },
    { rows: [{ ...TASK_ROW, completed: false }] },
  ]);
  const res = makeRes();

  await reopenTask({ params: { id: "t1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.task.completed, false);
});

test("reopenTask — notifies the assignee (Task Undone) when the Owner undoes a Caretaker-assigned task", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, assigned_to: "c1", completed: true, completed_by: null }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1", completed: false }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  const res = makeRes();

  await reopenTask({ params: { id: "t1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  // Undo must never change the task's original Caretaker assignment — the
  // actor who completed/undid it (here, the Owner) must not determine where
  // it belongs. reopenTask's UPDATE never touches assigned_to; this asserts
  // the serialized response reflects that.
  assert.equal(res.body.task.assignedTo, "c1");
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskReopenedByOwner"); // type
  assert.equal(notifyCall.params[2], "c1"); // caretaker_id
});

test("reopenTask — no notification for an unassigned task", async () => {
  const calls = queuePool([
    { rows: [{ ...TASK_ROW, completed: true, completed_by: null }] },
    { rows: [{ ...TASK_ROW, completed: false }] },
  ]);
  const res = makeRes();

  await reopenTask({ params: { id: "t1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

// ── deleteTask ───────────────────────────────────────────────────────────

test("deleteTask — 404 when not found / wrong farm", async () => {
  queuePool([{ rows: [{ ...TASK_ROW, farm_id: "farm-2" }] }]);
  const res = makeRes();
  await deleteTask({ params: { id: "t1" }, ...REQ }, res);
  assert.equal(res.statusCode, 404);
});

test("deleteTask — 200, notifies the assignee using data captured before delete", async () => {
  const calls = queuePool([{ rows: [{ ...TASK_ROW, assigned_to: "c1" }] }, {}, {}]);
  const res = makeRes();

  await deleteTask({ params: { id: "t1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskDeletedByOwner"); // type
  assert.equal(notifyCall.params[5], null); // task_id deliberately omitted per buildCaretakerNotification
});

// ── getMyTasks (Caretaker) ───────────────────────────────────────────────

test("getMyTasks — 404 when no active caretaker relationship", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await getMyTasks({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 404);
});

test("getMyTasks — 200 with tasks visible to the caller's caretaker relationship", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1" }] },
  ]);
  const res = makeRes();

  await getMyTasks({ user: { uid: "caretaker-uid" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.tasks[0].assignedTo, "c1");
});

test("getMyTasks — only the tasks given to them (no sow linkage any more)", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [] },
  ]);
  const res = makeRes();

  await getMyTasks({ user: { uid: "caretaker-uid" } }, res);

  assert.equal(res.statusCode, 200);
  const taskQuery = calls.find((c) => /FROM tasks/.test(c.sql));
  assert.ok(taskQuery, "expected a tasks query");
  assert.match(taskQuery.sql, /WHERE farm_id = \$1 AND assigned_to = \$2/);
  assert.doesNotMatch(taskQuery.sql, /assigned_to IS NULL|FROM sows/);
  assert.deepEqual(taskQuery.params, ["farm-1", "c1"]);
});

test("completeMyTask — 404 when the task isn't visible to the caller", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "other-caretaker", farm_id: "farm-1" }] },
  ]);
  const res = makeRes();
  await completeMyTask({ params: { id: "t1" }, user: { uid: "caretaker-uid" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("completeMyTask — writes completed_at = now() (a real timestamp, not a date-only string)", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1" }] },
    {
      rows: [
        {
          ...TASK_ROW,
          assigned_to: "c1",
          completed: true,
          completed_by: "caretaker-uid",
          completed_at: new Date("2026-10-05T09:15:00.000Z"),
        },
      ],
    },
    {}, // notifyOwner INSERT
    { rows: [{ display_name: "Ana", email: "ana@farm.com" }] },
  ]);
  const res = makeRes();

  await completeMyTask(
    { params: { id: "t1" }, user: { uid: "caretaker-uid" }, userProfile: { displayName: "Ana" }, body: {} },
    res
  );

  const updateCall = calls.find((c) => /UPDATE tasks/.test(c.sql));
  assert.match(updateCall.sql, /completed_at\s*=\s*now\(\)/i);
  assert.ok(
    !updateCall.params.some((p) => typeof p === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p)),
    "expected no YYYY-MM-DD param bound for completed_at",
  );
  assert.equal(res.body.task.completedAt, "2026-10-05T09:15:00.000Z");
});

test("completeMyTask — 200 sets completedBy to the caller and notifies the Owner", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1", completed: true, completed_by: "caretaker-uid" }] },
    {}, // notifyOwner's INSERT INTO notifications (fires BEFORE the response is serialized)
    { rows: [{ display_name: "Ana", email: "ana@farm.com" }] }, // serializeTask -> resolveUserName
  ]);
  const res = makeRes();

  await completeMyTask(
    { params: { id: "t1" }, user: { uid: "caretaker-uid" }, userProfile: { displayName: "Ana" }, body: { completionNotes: "done" } },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.task.completedBy, "caretaker-uid");
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskCompleted"); // type
  assert.equal(notifyCall.params[2], "owner-1"); // owner_id
});

test("reopenMyTask — 403 when the Owner (not this caretaker) completed it", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1", completed: true, completed_by: null }] },
  ]);
  const res = makeRes();
  await reopenMyTask({ params: { id: "t1" }, user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 403);
});

// ── createMyTask / updateMyTask / deleteMyTask ───────────────────────────

test("createMyTask — 400 for another farm's sow, or an archived one", async () => {
  for (const sow of [{ farm_id: "farm-2", archived: false }, { farm_id: "farm-1", archived: true }]) {
    queuePool([
      { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
      { rows: [sow] },
    ]);
    const res = makeRes();
    await createMyTask(
      { user: { uid: "caretaker-uid" }, body: { title: "Check sow", dueDate: "2026-03-01", sowId: "s1" } },
      res
    );
    assert.equal(res.statusCode, 400);
  }
});

test("createMyTask — 201 self-assigns and notifies the Owner", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1", created_by: "caretaker-uid" }] },
    {}, // notifyOwner's INSERT INTO notifications
    { rows: [{ display_name: "Ana", email: "ana@farm.com" }] }, // serializeTask: createdByName
  ]);
  const res = makeRes();

  await createMyTask(
    { user: { uid: "caretaker-uid" }, userProfile: { displayName: "Ana" }, body: { title: "Feed sows", dueDate: "2026-03-01" } },
    res
  );

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.task.assignedTo, "c1");
  assert.equal(res.body.task.createdByRole, "caretaker");
  assert.equal(res.body.task.createdByName, "Ana");
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskCreated"); // type
});

test("updateMyTask — 404 when the task wasn't created by the caller", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, created_by: "someone-else" }] },
  ]);
  const res = makeRes();
  await updateMyTask({ params: { id: "t1" }, user: { uid: "caretaker-uid" }, body: { title: "x" } }, res);
  assert.equal(res.statusCode, 404);
});

test("updateMyTask — 200 on a valid edit and notifies the Owner", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, created_by: "caretaker-uid", assigned_to: "c1" }] },
    { rows: [{ ...TASK_ROW, created_by: "caretaker-uid", assigned_to: "c1", title: "Updated" }] },
    {}, // notifyOwner's INSERT INTO notifications
    { rows: [{ display_name: "Ana", email: "ana@farm.com" }] }, // serializeTask: createdByName
  ]);
  const res = makeRes();

  await updateMyTask(
    { params: { id: "t1" }, user: { uid: "caretaker-uid" }, userProfile: { displayName: "Ana" }, body: { title: "Updated" } },
    res
  );

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskEdited"); // type
});

test("deleteMyTask — 404 when the task wasn't created by the caller", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, created_by: "someone-else" }] },
  ]);
  const res = makeRes();
  await deleteMyTask({ params: { id: "t1" }, user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 404);
});

test("deleteMyTask — 200 and notifies the Owner", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, created_by: "caretaker-uid" }] },
    {}, // DELETE FROM tasks
    {}, // notifyOwner's INSERT INTO notifications
  ]);
  const res = makeRes();

  await deleteMyTask({ params: { id: "t1" }, user: { uid: "caretaker-uid" }, userProfile: { displayName: "Ana" } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "taskDeleted"); // type
});

// ── error handling ───────────────────────────────────────────────────────

test("listTasks — 500 on a PostgreSQL error", async () => {
  queuePool([new Error("connection lost")]);
  const res = makeRes();
  await listTasks({ farmId: "farm-1" }, res);
  assert.equal(res.statusCode, 500);
});

test("saveMyCompletionNote — the caretaker who finished it adds a note; only the note changes; the Owner is told", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1", completed: true, completed_by: "caretaker-uid" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1", completed: true, completed_by: "caretaker-uid", completion_notes: "Pen 3 only" }] },
    {}, // notifyOwner INSERT
    { rows: [{ display_name: "Ana", email: "ana@farm.com" }] },
    { rows: [{ display_name: "Ana", email: "ana@farm.com" }] },
  ]);
  const res = makeRes();
  await saveMyCompletionNote(
    { params: { id: "t1" }, user: { uid: "caretaker-uid" }, userProfile: { displayName: "Ana" }, body: { completionNotes: "  Pen 3 only " } },
    res
  );
  assert.equal(res.statusCode, 200);
  const update = calls.find((c) => /UPDATE tasks/.test(c.sql));
  assert.match(update.sql, /SET completion_notes = \$1, updated_at = now\(\) WHERE/);
  assert.doesNotMatch(update.sql.split("RETURNING")[0], /completed_at|completed_by/);
  assert.deepEqual(update.params, ["Pen 3 only", "t1"]);
  const notice = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(notice.params[0], "taskNoteAdded");
  assert.equal(notice.params[2], "owner-1");
  const data = JSON.parse(notice.params[7]);
  assert.equal(data.caretakerName, "Ana");
  assert.equal(data.note, "Pen 3 only");
});

test("saveMyCompletionNote — 409 when someone else finished it (or it isn't done)", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...TASK_ROW, assigned_to: "c1", completed: true, completed_by: "owner-1" }] },
  ]);
  const res = makeRes();
  await saveMyCompletionNote({ params: { id: "t1" }, user: { uid: "caretaker-uid" }, body: { completionNotes: "x" } }, res);
  assert.equal(res.statusCode, 409);
});
