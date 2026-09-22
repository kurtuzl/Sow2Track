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

const {
  isFarrowableByCaretaker,
  actualGestationDays,
  buildFarrowedBy,
  serializeBreeding,
  buildOwnerNotification,
} = require("../src/controllers/breedingController");

// A fake Firestore doc snapshot — serializeBreeding only ever calls .id and
// .data(), never touches Firestore itself, so this is enough to unit test it
// directly without a real connection.
const fakeDoc = (id, data) => ({ id, data: () => data });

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

// Reproductive History — actualGestationDays (existing calc, also reused by
// syncPreviousGestationDays) and buildFarrowedBy (new, structured actor).

test("actualGestationDays — whole-day diff between breedingDate and farrowingDate", () => {
  assert.equal(actualGestationDays("2026-01-01", "2026-04-25"), 114);
});

test("actualGestationDays — unaffected by DST-crossing local dates (UTC-anchored)", () => {
  assert.equal(actualGestationDays("2026-03-01", "2026-06-23"), 114);
});

test("buildFarrowedBy — Owner, uses profile displayName", () => {
  assert.deepEqual(
    buildFarrowedBy("Owner", "uid-owner-1", { displayName: "Juan Dela Cruz", email: "juan@example.com" }),
    { role: "Owner", userId: "uid-owner-1", name: "Juan Dela Cruz" },
  );
});

test("buildFarrowedBy — Caretaker, uses profile displayName", () => {
  assert.deepEqual(
    buildFarrowedBy("Caretaker", "uid-caretaker-1", { displayName: "Maria Santos", email: "maria@example.com" }),
    { role: "Caretaker", userId: "uid-caretaker-1", name: "Maria Santos" },
  );
});

test("buildFarrowedBy — falls back to email when displayName is missing", () => {
  assert.deepEqual(
    buildFarrowedBy("Caretaker", "uid-caretaker-2", { displayName: "", email: "noname@example.com" }),
    { role: "Caretaker", userId: "uid-caretaker-2", name: "noname@example.com" },
  );
});

test("buildFarrowedBy — falls back to role when both displayName and email are missing", () => {
  assert.deepEqual(
    buildFarrowedBy("Owner", "uid-owner-2", {}),
    { role: "Owner", userId: "uid-owner-2", name: "Owner" },
  );
});

test("serializeBreeding — a legacy completed record (no stored actualGestationDays/farrowedBy) still computes actualGestationDays from breedingDate/farrowingDate", () => {
  const doc = fakeDoc("b-legacy", {
    sowId: "sow-1",
    sowNumber: "SW-001",
    breedingDate: "2026-01-01",
    gestationDays: 114,
    expectedFarrowingDate: "2026-04-25",
    pregnancyStatus: "confirmed",
    completed: true,
    farrowingDate: "2026-04-25",
    ownerId: "owner-1",
    // Deliberately no actualGestationDays or farrowedBy keys at all — this is
    // the shape of a record completed before those fields existed.
  });

  const result = serializeBreeding(doc);

  assert.equal(result.actualGestationDays, 114);
  assert.equal(result.farrowedBy, null);
});

test("serializeBreeding — a completed record missing farrowingDate returns actualGestationDays null", () => {
  const doc = fakeDoc("b-malformed", {
    sowId: "sow-1",
    sowNumber: "SW-001",
    breedingDate: "2026-01-01",
    gestationDays: 114,
    expectedFarrowingDate: "2026-04-25",
    pregnancyStatus: "confirmed",
    completed: true,
    ownerId: "owner-1",
  });

  assert.equal(serializeBreeding(doc).actualGestationDays, null);
});

test("serializeBreeding — an active (incomplete) record returns actualGestationDays null even if both dates happen to be present", () => {
  const doc = fakeDoc("b-active", {
    sowId: "sow-1",
    sowNumber: "SW-001",
    breedingDate: "2026-01-01",
    gestationDays: 114,
    expectedFarrowingDate: "2026-04-25",
    pregnancyStatus: "confirmed",
    completed: false,
    farrowingDate: "2026-04-25",
    ownerId: "owner-1",
  });

  assert.equal(serializeBreeding(doc).actualGestationDays, null);
});

// ── Phase 11 — Owner-notify-on-Caretaker-action ─────────────────────────────

test("buildOwnerNotification — farrowingRecorded carries caretakerName, sowNumber, litter counts", () => {
  const result = buildOwnerNotification("farrowingRecorded", {
    caretakerName: "Maria Santos",
    sowId: "sow-1",
    breedingId: "breeding-1",
    sowNumber: "SW-001",
    bornAlive: 8,
    totalBorn: 10,
  });
  assert.deepEqual(result, {
    type: "farrowingRecorded",
    sowId: "sow-1",
    breedingId: "breeding-1",
    taskId: null,
    healthAssessmentId: null,
    data: { caretakerName: "Maria Santos", sowNumber: "SW-001", bornAlive: 8, totalBorn: 10 },
  });
});

test("buildOwnerNotification — missing litter counts default to 0, never throws", () => {
  const result = buildOwnerNotification("farrowingRecorded", {
    caretakerName: "Maria",
    sowId: "sow-1",
    breedingId: "breeding-1",
    sowNumber: "SW-001",
  });
  assert.deepEqual(result.data, {
    caretakerName: "Maria",
    sowNumber: "SW-001",
    bornAlive: 0,
    totalBorn: 0,
  });
});

test("buildOwnerNotification — unknown type returns null (this controller only builds farrowingRecorded)", () => {
  assert.equal(buildOwnerNotification("caretakerJoined", {}), null);
  assert.equal(buildOwnerNotification("taskCompleted", {}), null);
});
