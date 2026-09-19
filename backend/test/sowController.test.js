// Sow-assignment (Phase 3) unit tests. Follows the same approach as
// caretakerController.test.js/notificationController.test.js: only the pure
// helper exported by sowController.js is exercised directly (no Firestore
// connection), since this backend has no test-double for firebase-admin. The
// Firestore-orchestrating handler (updateSow's assignedTo branch) is covered
// by the manual verification checklist in the implementation report instead.

const test = require("node:test");
const assert = require("node:assert/strict");

const { isAssignableCaretaker } = require("../src/controllers/sowController");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };

test("isAssignableCaretaker — true only for an active caretaker on the same farm", () => {
  assert.equal(
    isAssignableCaretaker({ farmId: "farm-1", ownerId: "owner-1", status: "active" }, REQ),
    true,
  );
});

test("isAssignableCaretaker — false for a pending caretaker", () => {
  assert.equal(
    isAssignableCaretaker({ farmId: "farm-1", ownerId: "owner-1", status: "pending" }, REQ),
    false,
  );
});

test("isAssignableCaretaker — false for a declined caretaker", () => {
  assert.equal(
    isAssignableCaretaker({ farmId: "farm-1", ownerId: "owner-1", status: "declined" }, REQ),
    false,
  );
});

test("isAssignableCaretaker — false for a different farm's active caretaker", () => {
  assert.equal(
    isAssignableCaretaker({ farmId: "farm-2", ownerId: "owner-1", status: "active" }, REQ),
    false,
  );
});

test("isAssignableCaretaker — false for a different owner's active caretaker", () => {
  assert.equal(
    isAssignableCaretaker({ farmId: "farm-1", ownerId: "owner-2", status: "active" }, REQ),
    false,
  );
});

test("isAssignableCaretaker — false for a missing document", () => {
  assert.equal(isAssignableCaretaker(null, REQ), false);
  assert.equal(isAssignableCaretaker(undefined, REQ), false);
});
