// Shared Caretaker access/authorization module (Phase 1 of the Caretaker
// Access redesign) — pure-function tests only. findMyActiveCaretaker is a
// single-query PostgreSQL read, already exercised indirectly through every
// controller test file that mocks pool.query (sowController.test.js,
// breedingController.test.js, healthAssessmentController.test.js,
// taskController.test.js, notificationController.test.js), so it is not
// re-tested here in isolation.

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  canViewSow,
  isAssignedSow,
  canSubmitHealthAssessment,
  canRecordFarrowing,
  isTaskVisibleToCaretaker,
} = require("../src/utils/caretakerAccess");

const CARETAKER = { id: "c1", farm_id: "farm-1" };

// ── canViewSow (VIEW) ────────────────────────────────────────────────────

test("canViewSow — true only for a non-archived sow in the caretaker's own farm that is ASSIGNED to them", () => {
  assert.equal(canViewSow({ farm_id: "farm-1", archived: false, assigned_to: "c1" }, CARETAKER), true);
});

test("canViewSow — false for an unassigned sow, or one assigned to another caretaker", () => {
  assert.equal(canViewSow({ farm_id: "farm-1", archived: false, assigned_to: null }, CARETAKER), false);
  assert.equal(canViewSow({ farm_id: "farm-1", archived: false, assigned_to: "someone-else" }, CARETAKER), false);
});

test("canViewSow — false for another farm's sow", () => {
  assert.equal(canViewSow({ farm_id: "farm-2", archived: false, assigned_to: "c1" }, CARETAKER), false);
});

test("canViewSow — false for an archived sow", () => {
  assert.equal(canViewSow({ farm_id: "farm-1", archived: true, assigned_to: "c1" }, CARETAKER), false);
});

test("canViewSow — false for a missing sow or caretaker", () => {
  assert.equal(canViewSow(null, CARETAKER), false);
  assert.equal(canViewSow({ farm_id: "farm-1", archived: false }, null), false);
});

// ── isAssignedSow (ASSIGNED) ─────────────────────────────────────────────

test("isAssignedSow — true only when assigned_to matches the caretaker's own id", () => {
  assert.equal(isAssignedSow({ assigned_to: "c1" }, CARETAKER), true);
  assert.equal(isAssignedSow({ assigned_to: "c2" }, CARETAKER), false);
  assert.equal(isAssignedSow({ assigned_to: null }, CARETAKER), false);
  assert.equal(isAssignedSow(null, CARETAKER), false);
});

// ── canSubmitHealthAssessment (ASSIGNED only — unchanged by this redesign) ─

test("canSubmitHealthAssessment — assignment alone is sufficient, no permission flag needed", () => {
  assert.equal(canSubmitHealthAssessment({ assigned_to: "c1" }, CARETAKER), true);
  assert.equal(
    canSubmitHealthAssessment({ assigned_to: "c1" }, { id: "c1", can_record_farrowing: false }),
    true
  );
  assert.equal(canSubmitHealthAssessment({ assigned_to: "c2" }, CARETAKER), false);
});

// ── canRecordFarrowing (ASSIGNED + ACTION PERMISSION) ───────────────────

test("canRecordFarrowing — her caretaker AND the Owner handed this farrowing to them", () => {
  assert.equal(canRecordFarrowing({ assigned_to: "c1" }, CARETAKER, { farrowing_caretaker_id: "c1" }), true);
});

test("canRecordFarrowing — assigned alone is not enough (the Owner records it)", () => {
  assert.equal(canRecordFarrowing({ assigned_to: "c1" }, CARETAKER, { farrowing_caretaker_id: null }), false);
  assert.equal(canRecordFarrowing({ assigned_to: "c1" }, CARETAKER, { farrowing_caretaker_id: "c2" }), false);
  assert.equal(canRecordFarrowing({ assigned_to: "c1" }, CARETAKER, null), false);
});

test("canRecordFarrowing — false when the sow is NOT assigned to this caretaker", () => {
  assert.equal(canRecordFarrowing({ assigned_to: "someone-else" }, CARETAKER), false);
  assert.equal(canRecordFarrowing({ assigned_to: null }, CARETAKER), false);
});

test("canRecordFarrowing — always re-derived from the passed-in rows, never a cached/client flag", () => {
  // Simulates a stale client that still believes it can farrow a sow it was
  // just unassigned from — the fresh `sow` row it must be re-fetched with
  // reflects the new assignee, so the check still correctly fails.
  const staleSow = { assigned_to: "someone-else" };
  assert.equal(canRecordFarrowing(staleSow, CARETAKER), false);
});

// ── isTaskVisibleToCaretaker (the OR-bug fix) ────────────────────────────

test("isTaskVisibleToCaretaker — visible when explicitly assigned to this caretaker (snake_case row)", () => {
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "c1", sow_id: null }, CARETAKER, false), true);
});

test("isTaskVisibleToCaretaker — visible when explicitly assigned to this caretaker (camelCase object)", () => {
  assert.equal(isTaskVisibleToCaretaker({ assignedTo: "c1", sowId: null }, CARETAKER, false), true);
});

test("isTaskVisibleToCaretaker — visible when a caretaker made it unassigned AND the linked sow is theirs", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assigned_to: null, sow_id: "s1", created_by: "ct-uid", owner_id: "o1" }, CARETAKER, true),
    true,
  );
});

test("isTaskVisibleToCaretaker — the Owner's own (\"Me\") task never shows to the sow's caretaker", () => {
  // "Who will do it? Me" saves no assignee — it stays the Owner's.
  assert.equal(
    isTaskVisibleToCaretaker({ assigned_to: null, sow_id: "s1", created_by: "o1", owner_id: "o1" }, CARETAKER, true),
    false,
  );
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: null, sowId: "s1", createdBy: "o1", ownerId: "o1" }, CARETAKER, true),
    false,
  );
});

test("isTaskVisibleToCaretaker — not visible when unassigned and the sow is NOT theirs", () => {
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: null, sow_id: "s1" }, CARETAKER, false), false);
});

test("isTaskVisibleToCaretaker — THE FIX: a task explicitly assigned to a DIFFERENT caretaker is never visible merely because its sow belongs to this caretaker", () => {
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "someone-else", sow_id: "s1" }, CARETAKER, true), false);
});

test("isTaskVisibleToCaretaker — false for a missing task or caretaker", () => {
  assert.equal(isTaskVisibleToCaretaker(null, CARETAKER, true), false);
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "c1" }, null, true), false);
});
