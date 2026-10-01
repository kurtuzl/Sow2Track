// Caretaker (Owner-side) unit tests. Follows the same approach as
// notificationController.test.js: only the pure helper functions exported by
// caretakerController.js are exercised directly (no Firestore connection),
// since this backend has no test-double for firebase-admin. The
// Firestore-orchestrating handlers (listCaretakers, inviteCaretaker,
// resendInvitation, removeCaretaker) are covered by the
// manual verification checklist in the implementation report instead.

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  normalizeEmail,
  isValidEmail,
  inFarm,
  pickUnlinkedCaretaker,
  pickLinkedCaretaker,
  hasActiveElsewhere,
  isActiveOnAnotherFarm,
  buildOwnerNotification,
  buildCaretakerInvitationNotification,
} = require("../src/controllers/caretakerController");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };

test("normalizeEmail — trims and lowercases", () => {
  assert.equal(normalizeEmail("  Maria@Farm.COM  "), "maria@farm.com");
});

test("normalizeEmail — non-string input becomes an empty string", () => {
  assert.equal(normalizeEmail(undefined), "");
  assert.equal(normalizeEmail(null), "");
  assert.equal(normalizeEmail(42), "");
});

test("isValidEmail — accepts ordinary addresses", () => {
  assert.equal(isValidEmail("maria@farm.com"), true);
  assert.equal(isValidEmail("j.delacruz@sow2track.ph"), true);
});

test("isValidEmail — rejects malformed input", () => {
  assert.equal(isValidEmail(""), false);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail("missing-domain@"), false);
  assert.equal(isValidEmail("@missing-local.com"), false);
  assert.equal(isValidEmail("has spaces@farm.com"), false);
});

test("inFarm — matches only when both farmId and ownerId match the request", () => {
  assert.equal(inFarm({ farmId: "farm-1", ownerId: "owner-1" }, REQ), true);
  assert.equal(inFarm({ farmId: "farm-2", ownerId: "owner-1" }, REQ), false);
  assert.equal(inFarm({ farmId: "farm-1", ownerId: "owner-2" }, REQ), false);
});

test("inFarm — falsy for a missing document", () => {
  assert.equal(inFarm(null, REQ), false);
  assert.equal(inFarm(undefined, REQ), false);
});

test("pickUnlinkedCaretaker — picks the most recently invited unlinked candidate", () => {
  const older = { id: "c1", invitedAt: new Date("2026-01-01") };
  const newer = { id: "c2", invitedAt: new Date("2026-02-01") };
  assert.equal(pickUnlinkedCaretaker([older, newer]), newer);
  assert.equal(pickUnlinkedCaretaker([newer, older]), newer);
});

test("pickUnlinkedCaretaker — ignores candidates already linked to someone else", () => {
  const linked = { id: "c1", invitedAt: new Date("2026-02-01"), caretakerUid: "other-uid" };
  const unlinked = { id: "c2", invitedAt: new Date("2026-01-01") };
  assert.equal(pickUnlinkedCaretaker([linked, unlinked]), unlinked);
});

test("pickUnlinkedCaretaker — null when every candidate is already linked", () => {
  const a = { id: "c1", invitedAt: new Date(), caretakerUid: "uid-a" };
  const b = { id: "c2", invitedAt: new Date(), caretakerUid: "uid-b" };
  assert.equal(pickUnlinkedCaretaker([a, b]), null);
});

test("pickUnlinkedCaretaker — null for an empty list", () => {
  assert.equal(pickUnlinkedCaretaker([]), null);
});

test("pickUnlinkedCaretaker — tolerates Firestore Timestamp-shaped invitedAt (toMillis)", () => {
  const asTimestamp = (ms) => ({ toMillis: () => ms });
  const older = { id: "c1", invitedAt: asTimestamp(1000) };
  const newer = { id: "c2", invitedAt: asTimestamp(2000) };
  assert.equal(pickUnlinkedCaretaker([older, newer]), newer);
});

// ── Phase 11 — Owner-notify-on-Caretaker-action ─────────────────────────────

test("buildOwnerNotification — caretakerJoined", () => {
  const result = buildOwnerNotification("caretakerJoined", { caretakerName: "Maria Santos" });
  assert.deepEqual(result, {
    type: "caretakerJoined",
    sowId: null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: { caretakerName: "Maria Santos" },
  });
});

test("buildOwnerNotification — invitationDeclined", () => {
  const result = buildOwnerNotification("invitationDeclined", { caretakerName: "Maria Santos" });
  assert.equal(result.type, "invitationDeclined");
  assert.deepEqual(result.data, { caretakerName: "Maria Santos" });
});

test("buildOwnerNotification — caretakerLeaveRequested carries the sow/task counts", () => {
  const result = buildOwnerNotification("caretakerLeaveRequested", {
    caretakerName: "Maria Santos",
    assignedSowCount: 3,
    activeTaskCount: 2,
  });
  assert.equal(result.type, "caretakerLeaveRequested");
  assert.deepEqual(result.data, {
    caretakerName: "Maria Santos",
    assignedSowCount: 3,
    activeTaskCount: 2,
  });
});

test("buildOwnerNotification — caretakerLeaveRequested defaults missing counts to 0", () => {
  const result = buildOwnerNotification("caretakerLeaveRequested", { caretakerName: "Maria" });
  assert.deepEqual(result.data, { caretakerName: "Maria", assignedSowCount: 0, activeTaskCount: 0 });
});

test("buildOwnerNotification — missing caretakerName falls back to an empty string, never throws", () => {
  const result = buildOwnerNotification("caretakerJoined", {});
  assert.deepEqual(result.data, { caretakerName: "" });
});

test("buildOwnerNotification — unknown type returns null (this controller only builds its own 3 types)", () => {
  assert.equal(buildOwnerNotification("taskCompleted", { caretakerName: "Maria" }), null);
  assert.equal(buildOwnerNotification("farrowingRecorded", { caretakerName: "Maria" }), null);
  assert.equal(buildOwnerNotification("somethingElse", {}), null);
});

// ── Phase 12 — declined-blocks-re-invite / one-farm-rule / notification-based
//    invitation flow ─────────────────────────────────────────────────────────

test("pickLinkedCaretaker — prefers the active relationship over any pending one, regardless of order", () => {
  const pending = { id: "c1", status: "pending", invitedAt: new Date("2026-02-01") };
  const active = { id: "c2", status: "active", invitedAt: new Date("2026-01-01") };
  assert.equal(pickLinkedCaretaker([pending, active]), active);
  assert.equal(pickLinkedCaretaker([active, pending]), active);
});

test("pickLinkedCaretaker — with no active relationship, picks the most recently invited pending one", () => {
  const older = { id: "c1", status: "pending", invitedAt: new Date("2026-01-01") };
  const newer = { id: "c2", status: "pending", invitedAt: new Date("2026-02-01") };
  assert.equal(pickLinkedCaretaker([older, newer]), newer);
});

test("pickLinkedCaretaker — null for an empty list", () => {
  assert.equal(pickLinkedCaretaker([]), null);
});

test("hasActiveElsewhere — true when another linked relationship is active (Issue 9 one-farm rule)", () => {
  assert.equal(hasActiveElsewhere([{ status: "active" }]), true);
  assert.equal(hasActiveElsewhere([{ status: "pending" }, { status: "active" }]), true);
});

test("hasActiveElsewhere — false when every other relationship is pending or declined", () => {
  assert.equal(hasActiveElsewhere([]), false);
  assert.equal(hasActiveElsewhere([{ status: "pending" }]), false);
  assert.equal(hasActiveElsewhere([{ status: "declined" }, { status: "pending" }]), false);
});

test("isActiveOnAnotherFarm — true when an active doc exists on a different farm (Issue 9, invite-time)", () => {
  assert.equal(
    isActiveOnAnotherFarm([{ status: "active", farmId: "farm-2" }], "farm-1"),
    true
  );
  assert.equal(
    isActiveOnAnotherFarm(
      [{ status: "pending", farmId: "farm-1" }, { status: "active", farmId: "farm-2" }],
      "farm-1"
    ),
    true
  );
});

test("isActiveOnAnotherFarm — false when the only active doc is on the SAME farm being invited to", () => {
  assert.equal(isActiveOnAnotherFarm([{ status: "active", farmId: "farm-1" }], "farm-1"), false);
});

test("isActiveOnAnotherFarm — false when no candidate is active anywhere", () => {
  assert.equal(isActiveOnAnotherFarm([], "farm-1"), false);
  assert.equal(isActiveOnAnotherFarm([{ status: "pending", farmId: "farm-2" }], "farm-1"), false);
  assert.equal(isActiveOnAnotherFarm([{ status: "declined", farmId: "farm-2" }], "farm-1"), false);
});

test("buildCaretakerInvitationNotification — shape carries farmName/ownerName, no sow/task/breeding/assessment refs", () => {
  const result = buildCaretakerInvitationNotification("Green Valley Farm", "Juan Dela Cruz");
  assert.deepEqual(result, {
    type: "farmInvitation",
    sowId: null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: { farmName: "Green Valley Farm", ownerName: "Juan Dela Cruz" },
  });
});

test("buildCaretakerInvitationNotification — missing farmName/ownerName fall back to empty strings, never throws", () => {
  const result = buildCaretakerInvitationNotification(null, undefined);
  assert.deepEqual(result.data, { farmName: "", ownerName: "" });
});
