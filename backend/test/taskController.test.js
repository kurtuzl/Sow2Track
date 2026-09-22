// Caretaker Task access (Phase 5) unit tests. Follows the same approach as
// sowController.test.js/notificationController.test.js: only the pure
// functions exported by taskController.js are exercised directly (no
// Firestore connection), since this backend has no test-double for
// firebase-admin. `isTaskVisibleToCaretaker` is the single rule that backs
// both `GET /api/tasks/mine`'s bulk filtering (via `filterMyTasks`) and the
// per-task authorization `resolveMyVisibleTask` uses for complete/reopen —
// so testing it here covers "prevent arbitrary task completion/reopening" as
// well as "excludes another Caretaker's tasks" and "assignedTo/assigned-sow
// matching". Same-farm scoping (`GET /api/tasks/mine`'s `where farmId ==`)
// and rejecting a pending/declined caretaker (`findMyActiveCaretaker`'s
// Firestore query + status check, identical in shape to the already-covered
// pattern in sowController.js) are Firestore-orchestrating and covered by
// the manual verification checklist instead.

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  filterMyTasks,
  isTaskVisibleToCaretaker,
  buildOwnerNotification,
} = require("../src/controllers/taskController");

test("isTaskVisibleToCaretaker — true when directly assigned to the caretaker", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: "caretaker-1", sowId: null }, "caretaker-1", false),
    true,
  );
});

test("isTaskVisibleToCaretaker — true when tied to one of the caretaker's assigned sows", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: null, sowId: "sow-1" }, "caretaker-1", true),
    true,
  );
});

test("isTaskVisibleToCaretaker — true when assigned to a different caretaker but for one of my sows", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: "caretaker-2", sowId: "sow-1" }, "caretaker-1", true),
    true,
  );
});

test("isTaskVisibleToCaretaker — false when assigned to a different caretaker and not for my sow", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: "caretaker-2", sowId: "sow-1" }, "caretaker-1", false),
    false,
  );
});

test("isTaskVisibleToCaretaker — false for an unassigned, unrelated task", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: null, sowId: null }, "caretaker-1", false),
    false,
  );
});

test("isTaskVisibleToCaretaker — false for a missing document", () => {
  assert.equal(isTaskVisibleToCaretaker(null, "caretaker-1", true), false);
  assert.equal(isTaskVisibleToCaretaker(undefined, "caretaker-1", true), false);
});

test("filterMyTasks — keeps tasks assigned directly to the caretaker", () => {
  const tasks = [
    { id: "t1", assignedTo: "caretaker-1", sowId: null },
    { id: "t2", assignedTo: "caretaker-2", sowId: null },
  ];
  const result = filterMyTasks(tasks, "caretaker-1", new Set());
  assert.deepEqual(result.map((t) => t.id), ["t1"]);
});

test("filterMyTasks — keeps tasks tied to one of the caretaker's assigned sows", () => {
  const tasks = [
    { id: "t1", assignedTo: null, sowId: "sow-1" },
    { id: "t2", assignedTo: null, sowId: "sow-2" },
  ];
  const result = filterMyTasks(tasks, "caretaker-1", new Set(["sow-1"]));
  assert.deepEqual(result.map((t) => t.id), ["t1"]);
});

test("filterMyTasks — excludes another caretaker's task not tied to my sows", () => {
  const tasks = [{ id: "t1", assignedTo: "caretaker-2", sowId: "sow-9" }];
  const result = filterMyTasks(tasks, "caretaker-1", new Set(["sow-1"]));
  assert.deepEqual(result, []);
});

test("filterMyTasks — a task can match via either rule at once without duplication", () => {
  const tasks = [{ id: "t1", assignedTo: "caretaker-1", sowId: "sow-1" }];
  const result = filterMyTasks(tasks, "caretaker-1", new Set(["sow-1"]));
  assert.deepEqual(result.map((t) => t.id), ["t1"]);
});

test("filterMyTasks — excludes unassigned tasks with no related sow", () => {
  const tasks = [{ id: "t1", assignedTo: null, sowId: null }];
  const result = filterMyTasks(tasks, "caretaker-1", new Set());
  assert.deepEqual(result, []);
});

// ── Phase 11 — Owner-notify-on-Caretaker-action ─────────────────────────────

test("buildOwnerNotification — taskCompleted carries caretakerName, taskTitle, sowId, taskId", () => {
  const result = buildOwnerNotification("taskCompleted", {
    caretakerName: "Maria Santos",
    taskTitle: "Morning Feed Check",
    sowId: "sow-1",
    taskId: "task-1",
  });
  assert.deepEqual(result, {
    type: "taskCompleted",
    sowId: "sow-1",
    breedingId: null,
    taskId: "task-1",
    healthAssessmentId: null,
    data: { caretakerName: "Maria Santos", taskTitle: "Morning Feed Check" },
  });
});

test("buildOwnerNotification — taskCompleted with no sow (general task) leaves sowId null", () => {
  const result = buildOwnerNotification("taskCompleted", {
    caretakerName: "Maria",
    taskTitle: "General task",
    taskId: "task-1",
  });
  assert.equal(result.sowId, null);
});

test("buildOwnerNotification — missing fields fall back to empty strings, never throws", () => {
  const result = buildOwnerNotification("taskCompleted", {});
  assert.deepEqual(result.data, { caretakerName: "", taskTitle: "" });
});

test("buildOwnerNotification — unknown type returns null (this controller only builds taskCompleted)", () => {
  assert.equal(buildOwnerNotification("caretakerJoined", {}), null);
  assert.equal(buildOwnerNotification("farrowingRecorded", {}), null);
});
