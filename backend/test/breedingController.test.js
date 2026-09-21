// Caretaker Farrowing Access (Phase 7) unit tests. Follows the same approach
// as taskController.test.js/sowController.test.js: only the pure function
// exported by breedingController.js is exercised directly (no Firestore
// connection), since this backend has no test-double for firebase-admin.
// Same-farm scoping and rejecting a pending/declined/inactive caretaker are
// Firestore-orchestrating (`findMyActiveCaretaker`'s query + status check,
// identical in shape to the already-covered pattern in sowController.js/
// taskController.js) and are covered by the manual verification checklist
// instead.

const test = require("node:test");
const assert = require("node:assert/strict");

const { isFarrowableByCaretaker } = require("../src/controllers/breedingController");

const CARETAKER = { id: "caretaker-1", farmId: "farm-1", farrowingAccess: true };

test("isFarrowableByCaretaker — true for correct farm + assigned sow + access granted", () => {
  assert.equal(
    isFarrowableByCaretaker(
      { farmId: "farm-1" },
      { assignedTo: "caretaker-1" },
      CARETAKER,
    ),
    true,
  );
});

test("isFarrowableByCaretaker — false for a different farm's breeding", () => {
  assert.equal(
    isFarrowableByCaretaker(
      { farmId: "farm-2" },
      { assignedTo: "caretaker-1" },
      CARETAKER,
    ),
    false,
  );
});

test("isFarrowableByCaretaker — false when the sow is not assigned to this caretaker", () => {
  assert.equal(
    isFarrowableByCaretaker(
      { farmId: "farm-1" },
      { assignedTo: "caretaker-2" },
      CARETAKER,
    ),
    false,
  );
});

test("isFarrowableByCaretaker — false when the sow is unassigned", () => {
  assert.equal(
    isFarrowableByCaretaker(
      { farmId: "farm-1" },
      { assignedTo: null },
      CARETAKER,
    ),
    false,
  );
});

test("isFarrowableByCaretaker — false when farrowingAccess is false, even for their own assigned sow", () => {
  assert.equal(
    isFarrowableByCaretaker(
      { farmId: "farm-1" },
      { assignedTo: "caretaker-1" },
      { ...CARETAKER, farrowingAccess: false },
    ),
    false,
  );
});

test("isFarrowableByCaretaker — false for a missing breeding", () => {
  assert.equal(
    isFarrowableByCaretaker(null, { assignedTo: "caretaker-1" }, CARETAKER),
    false,
  );
});

test("isFarrowableByCaretaker — false for a missing sow", () => {
  assert.equal(
    isFarrowableByCaretaker({ farmId: "farm-1" }, null, CARETAKER),
    false,
  );
});

test("isFarrowableByCaretaker — false for a missing/null caretaker (no active relationship)", () => {
  assert.equal(
    isFarrowableByCaretaker(
      { farmId: "farm-1" },
      { assignedTo: "caretaker-1" },
      null,
    ),
    false,
  );
});
