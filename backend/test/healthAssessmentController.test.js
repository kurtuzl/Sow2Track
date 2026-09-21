// Caretaker Sow Condition (Phase 8) unit tests. Follows the same approach as
// breedingController.test.js: only the pure functions exported by
// healthAssessmentController.js are exercised directly (no Firestore
// connection), since this backend has no test-double for firebase-admin.
// Same-farm scoping and rejecting a pending/declined/inactive caretaker are
// Firestore-orchestrating (`findMyActiveCaretaker`'s query + status check,
// identical in shape to the already-covered pattern in breedingController.js/
// sowController.js/taskController.js) and are covered by the manual
// verification checklist instead.

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  filterMyAssessments,
  isAssessableByCaretaker,
} = require("../src/controllers/healthAssessmentController");

test("filterMyAssessments — keeps an assessment whose sowId is in mySowIds", () => {
  const result = filterMyAssessments(
    [{ id: "a-1", sowId: "sow-1" }],
    new Set(["sow-1"]),
  );
  assert.deepEqual(result, [{ id: "a-1", sowId: "sow-1" }]);
});

test("filterMyAssessments — excludes an assessment for a sow not in mySowIds (another caretaker's sow, or unassigned)", () => {
  const result = filterMyAssessments(
    [{ id: "a-1", sowId: "sow-2" }],
    new Set(["sow-1"]),
  );
  assert.deepEqual(result, []);
});

test("filterMyAssessments — empty mySowIds excludes everything", () => {
  const result = filterMyAssessments(
    [{ id: "a-1", sowId: "sow-1" }],
    new Set(),
  );
  assert.deepEqual(result, []);
});

const CARETAKER = { id: "caretaker-1", farmId: "farm-1" };

test("isAssessableByCaretaker — true for correct farm + assigned sow", () => {
  assert.equal(
    isAssessableByCaretaker(
      { farmId: "farm-1" },
      { assignedTo: "caretaker-1" },
      CARETAKER,
    ),
    true,
  );
});

test("isAssessableByCaretaker — false for a different farm's breeding", () => {
  assert.equal(
    isAssessableByCaretaker(
      { farmId: "farm-2" },
      { assignedTo: "caretaker-1" },
      CARETAKER,
    ),
    false,
  );
});

test("isAssessableByCaretaker — false when the sow is not assigned to this caretaker", () => {
  assert.equal(
    isAssessableByCaretaker(
      { farmId: "farm-1" },
      { assignedTo: "caretaker-2" },
      CARETAKER,
    ),
    false,
  );
});

test("isAssessableByCaretaker — false when the sow is unassigned", () => {
  assert.equal(
    isAssessableByCaretaker(
      { farmId: "farm-1" },
      { assignedTo: null },
      CARETAKER,
    ),
    false,
  );
});

test("isAssessableByCaretaker — false for a missing breeding", () => {
  assert.equal(
    isAssessableByCaretaker(null, { assignedTo: "caretaker-1" }, CARETAKER),
    false,
  );
});

test("isAssessableByCaretaker — false for a missing sow", () => {
  assert.equal(
    isAssessableByCaretaker({ farmId: "farm-1" }, null, CARETAKER),
    false,
  );
});

test("isAssessableByCaretaker — false for a missing/null caretaker (no active relationship)", () => {
  assert.equal(
    isAssessableByCaretaker(
      { farmId: "farm-1" },
      { assignedTo: "caretaker-1" },
      null,
    ),
    false,
  );
});
