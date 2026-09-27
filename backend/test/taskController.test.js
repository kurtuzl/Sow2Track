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
  buildCaretakerNotification,
  shouldNotifyAssignment,
  resolveCompletedByIdentity,
  isTaskOwnedByCreator,
  isOwnerTask,
  isCaretakerManagementTask,
  isCaretakerAssignable,
} = require("../src/controllers/taskController");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };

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

// ── Owner-assigns-task-to-Caretaker notification ────────────────────────────

test("buildCaretakerNotification — taskAssigned carries taskTitle, sowId, taskId", () => {
  const result = buildCaretakerNotification("taskAssigned", {
    taskTitle: "Morning Feed Check",
    sowId: "sow-1",
    taskId: "task-1",
  });
  assert.deepEqual(result, {
    type: "taskAssigned",
    sowId: "sow-1",
    breedingId: null,
    taskId: "task-1",
    healthAssessmentId: null,
    data: { taskTitle: "Morning Feed Check" },
  });
});

test("buildCaretakerNotification — taskAssigned with no sow (general task) leaves sowId null", () => {
  const result = buildCaretakerNotification("taskAssigned", {
    taskTitle: "General task",
    taskId: "task-1",
  });
  assert.equal(result.sowId, null);
});

test("buildCaretakerNotification — missing fields fall back to empty strings, never throws", () => {
  const result = buildCaretakerNotification("taskAssigned", {});
  assert.deepEqual(result.data, { taskTitle: "" });
});

test("buildCaretakerNotification — unknown type returns null (this controller only builds taskAssigned)", () => {
  assert.equal(buildCaretakerNotification("taskCompleted", {}), null);
  assert.equal(buildCaretakerNotification("caretakerJoined", {}), null);
});

test("shouldNotifyAssignment — true for a brand-new assignment (previous is null)", () => {
  assert.equal(shouldNotifyAssignment(null, "caretaker-1"), true);
});

test("shouldNotifyAssignment — true for a reassignment to a different caretaker", () => {
  assert.equal(shouldNotifyAssignment("caretaker-1", "caretaker-2"), true);
});

test("shouldNotifyAssignment — false for a no-op re-save of the same assignee", () => {
  assert.equal(shouldNotifyAssignment("caretaker-1", "caretaker-1"), false);
});

test("shouldNotifyAssignment — false when assignedTo is untouched by the update (undefined)", () => {
  assert.equal(shouldNotifyAssignment("caretaker-1", undefined), false);
  assert.equal(shouldNotifyAssignment(null, undefined), false);
});

test("shouldNotifyAssignment — false for an unassignment (next is null)", () => {
  assert.equal(shouldNotifyAssignment("caretaker-1", null), false);
});

// ── "Completed by" identity resolution — never a proxy via assignedTo ──────

test("resolveCompletedByIdentity — null for a not-yet-completed task", () => {
  assert.equal(resolveCompletedByIdentity({ completed: false, completedBy: null, ownerId: "owner-1" }), null);
  assert.equal(resolveCompletedByIdentity(null), null);
  assert.equal(resolveCompletedByIdentity(undefined), null);
});

test("resolveCompletedByIdentity — caretaker uid + role when completedBy is set", () => {
  const result = resolveCompletedByIdentity({
    completed: true,
    completedBy: "caretaker-uid-1",
    ownerId: "owner-1",
  });
  assert.deepEqual(result, { uid: "caretaker-uid-1", role: "caretaker" });
});

test("resolveCompletedByIdentity — falls back to ownerId + owner role when completedBy is null (Owner's own completeTask never sets it)", () => {
  const result = resolveCompletedByIdentity({
    completed: true,
    completedBy: null,
    ownerId: "owner-1",
  });
  assert.deepEqual(result, { uid: "owner-1", role: "owner" });
});

test("resolveCompletedByIdentity — never falls back to assignedTo, even when present", () => {
  const result = resolveCompletedByIdentity({
    completed: true,
    completedBy: null,
    ownerId: "owner-1",
    assignedTo: "caretaker-relationship-id-9",
  });
  assert.equal(result.uid, "owner-1");
  assert.notEqual(result.uid, "caretaker-relationship-id-9");
});

// ── Caretaker edit/delete own created tasks ─────────────────────────────────

test("isTaskOwnedByCreator — true when createdBy matches the caller's own uid", () => {
  assert.equal(
    isTaskOwnedByCreator({ createdBy: "caretaker-uid-1" }, "caretaker-uid-1"),
    true,
  );
});

test("isTaskOwnedByCreator — false for a task merely assigned to (not created by) the caller", () => {
  // e.g. an Owner-created task assigned to this caretaker: createdBy is the
  // Owner's own uid, not this caller's.
  assert.equal(
    isTaskOwnedByCreator({ createdBy: "owner-uid-1", assignedTo: "caretaker-1" }, "caretaker-uid-1"),
    false,
  );
});

test("isTaskOwnedByCreator — false when createdBy is null (legacy task, or never set)", () => {
  assert.equal(isTaskOwnedByCreator({ createdBy: null }, "caretaker-uid-1"), false);
});

test("isTaskOwnedByCreator — false for a missing document or missing caller uid", () => {
  assert.equal(isTaskOwnedByCreator(null, "caretaker-uid-1"), false);
  assert.equal(isTaskOwnedByCreator({ createdBy: "caretaker-uid-1" }, undefined), false);
});

// ── Owner Tasks list — excludes any Caretaker-assigned task, regardless of
// completion status (the approved ownership rule) ──────────────────────────

test("isOwnerTask — true for an unassigned task", () => {
  assert.equal(isOwnerTask({ assignedTo: null }), true);
});

test("isOwnerTask — false for a task assigned to a caretaker, whether active or completed", () => {
  assert.equal(isOwnerTask({ assignedTo: "caretaker-1", completed: false }), false);
  assert.equal(isOwnerTask({ assignedTo: "caretaker-1", completed: true }), false);
});

test("isOwnerTask — false for a missing document", () => {
  assert.equal(isOwnerTask(null), false);
  assert.equal(isOwnerTask(undefined), false);
});

test("isOwnerTask — does not consult completedBy: an unassigned task a Caretaker completed via sow-tie visibility is still an Owner task", () => {
  assert.equal(
    isOwnerTask({ assignedTo: null, completed: true, completedBy: "caretaker-uid-1" }),
    true,
  );
});

// ── The 4 approved scenarios, end-to-end at the pure-function level ────────

test("Case 1: Owner task (assignedTo null), Owner completes -> Owner still sees it", () => {
  const task = { assignedTo: null, completed: true, completedBy: null, ownerId: "owner-1" };
  assert.equal(isOwnerTask(task), true);
  assert.deepEqual(resolveCompletedByIdentity(task), { uid: "owner-1", role: "owner" });
});

test("Case 2: Owner-assigned Caretaker task, Caretaker completes -> excluded from Owner's list", () => {
  const task = {
    assignedTo: "caretaker-1",
    completed: true,
    completedBy: "caretaker-uid-1",
    ownerId: "owner-1",
  };
  assert.equal(isOwnerTask(task), false);
  // still visible to the caretaker it's assigned to, regardless of completion
  assert.equal(isTaskVisibleToCaretaker(task, "caretaker-1", false), true);
});

test("Case 3: Owner-assigned Caretaker task, Owner completes -> excluded from Owner's list; Caretaker still sees it, with the Owner resolved as completer", () => {
  const task = { assignedTo: "caretaker-1", completed: true, completedBy: null, ownerId: "owner-1" };
  assert.equal(isOwnerTask(task), false);
  assert.equal(isTaskVisibleToCaretaker(task, "caretaker-1", false), true);
  assert.deepEqual(resolveCompletedByIdentity(task), { uid: "owner-1", role: "owner" });
});

test("Case 4: Caretaker self-created task -> excluded from Owner's list (assignedTo is always set to the caretaker at creation); Caretaker sees it", () => {
  const task = {
    assignedTo: "caretaker-1",
    createdBy: "caretaker-uid-1",
    completed: true,
    completedBy: "caretaker-uid-1",
    ownerId: "owner-1",
  };
  assert.equal(isOwnerTask(task), false);
  assert.equal(isTaskVisibleToCaretaker(task, "caretaker-1", false), true);
});

test("An Owner task with assignedTo null works normally across Active/Missing/Completed (isOwnerTask never depends on completed status or due date)", () => {
  assert.equal(isOwnerTask({ assignedTo: null, completed: false, dueDate: "2099-01-01" }), true); // active
  assert.equal(isOwnerTask({ assignedTo: null, completed: false, dueDate: "2000-01-01" }), true); // missing/overdue
  assert.equal(isOwnerTask({ assignedTo: null, completed: true, dueDate: "2000-01-01" }), true); // completed
});

// ── GET /api/tasks/caretaker-management — the exact complement of isOwnerTask,
// independent of completedBy (Owner Caretaker Management's own data source) ─

test("isCaretakerManagementTask — false for an unassigned task", () => {
  assert.equal(isCaretakerManagementTask({ assignedTo: null }), false);
});

test("isCaretakerManagementTask — true for a task assigned to a caretaker, whether active or completed", () => {
  assert.equal(isCaretakerManagementTask({ assignedTo: "caretaker-1", completed: false }), true);
  assert.equal(isCaretakerManagementTask({ assignedTo: "caretaker-1", completed: true }), true);
});

test("isCaretakerManagementTask — false for a missing document", () => {
  assert.equal(isCaretakerManagementTask(null), false);
  assert.equal(isCaretakerManagementTask(undefined), false);
});

test("isCaretakerManagementTask — is the exact complement of isOwnerTask for any assignedTo value", () => {
  for (const assignedTo of [null, undefined, "", "caretaker-1"]) {
    for (const completed of [false, true]) {
      const task = { assignedTo, completed };
      assert.notEqual(isOwnerTask(task), isCaretakerManagementTask(task));
    }
  }
});

test("isCaretakerManagementTask — does not consult completedBy: an Owner-completed Caretaker-assigned task is still included", () => {
  assert.equal(
    isCaretakerManagementTask({ assignedTo: "caretaker-1", completed: true, completedBy: null }),
    true,
  );
});

// ── The 4 approved verification scenarios, end-to-end at the pure-function
// level (no Firestore) ──────────────────────────────────────────────────────

test("A. Owner assigns task to Caretaker (active) -> included in Caretaker Management, excluded from Owner Tasks", () => {
  const task = { assignedTo: "caretaker-1", completed: false, completedBy: null, ownerId: "owner-1" };
  assert.equal(isCaretakerManagementTask(task), true);
  assert.equal(isOwnerTask(task), false);
});

test("B. Caretaker completes an Owner-assigned task -> still included in Caretaker Management (now as completed), excluded from Owner Tasks", () => {
  const task = {
    assignedTo: "caretaker-1",
    completed: true,
    completedBy: "caretaker-uid-1",
    ownerId: "owner-1",
  };
  assert.equal(isCaretakerManagementTask(task), true);
  assert.equal(isOwnerTask(task), false);
  assert.deepEqual(resolveCompletedByIdentity(task), { uid: "caretaker-uid-1", role: "caretaker" });
});

test("C. Owner completes an Owner-assigned Caretaker task -> still included in Caretaker Management (as completed), excluded from Owner Tasks, completer resolves to the Owner", () => {
  const task = { assignedTo: "caretaker-1", completed: true, completedBy: null, ownerId: "owner-1" };
  assert.equal(isCaretakerManagementTask(task), true);
  assert.equal(isOwnerTask(task), false);
  assert.deepEqual(resolveCompletedByIdentity(task), { uid: "owner-1", role: "owner" });
});

test("D. Caretaker self-created task -> included in Caretaker Management workload/history, excluded from Owner Tasks", () => {
  const task = {
    assignedTo: "caretaker-1",
    createdBy: "caretaker-uid-1",
    completed: false,
    completedBy: null,
    ownerId: "owner-1",
  };
  assert.equal(isCaretakerManagementTask(task), true);
  assert.equal(isOwnerTask(task), false);
});

// ── Issue 11 — task assignment is active-caretaker-only ─────────────────────

test("isCaretakerAssignable — true for an active caretaker in the same farm", () => {
  assert.equal(
    isCaretakerAssignable({ farmId: "farm-1", ownerId: "owner-1", status: "active" }, REQ),
    true,
  );
});

test("isCaretakerAssignable — false for a pending caretaker, even in the same farm", () => {
  assert.equal(
    isCaretakerAssignable({ farmId: "farm-1", ownerId: "owner-1", status: "pending" }, REQ),
    false,
  );
});

test("isCaretakerAssignable — false for a declined caretaker, even in the same farm", () => {
  assert.equal(
    isCaretakerAssignable({ farmId: "farm-1", ownerId: "owner-1", status: "declined" }, REQ),
    false,
  );
});

test("isCaretakerAssignable — false for an active caretaker in a DIFFERENT farm", () => {
  assert.equal(
    isCaretakerAssignable({ farmId: "farm-2", ownerId: "owner-1", status: "active" }, REQ),
    false,
  );
});

test("isCaretakerAssignable — false for an active caretaker owned by a DIFFERENT owner", () => {
  assert.equal(
    isCaretakerAssignable({ farmId: "farm-1", ownerId: "owner-2", status: "active" }, REQ),
    false,
  );
});

test("isCaretakerAssignable — false for a missing document", () => {
  assert.equal(isCaretakerAssignable(null, REQ), false);
  assert.equal(isCaretakerAssignable(undefined, REQ), false);
});
