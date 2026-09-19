// Caretaker (Owner-side) unit tests. Follows the same approach as
// notificationController.test.js: only the pure helper functions exported by
// caretakerController.js are exercised directly (no Firestore connection),
// since this backend has no test-double for firebase-admin. The
// Firestore-orchestrating handlers (listCaretakers, inviteCaretaker,
// resendInvitation, updateCaretaker, removeCaretaker) are covered by the
// manual verification checklist in the implementation report instead.

const test = require("node:test");
const assert = require("node:assert/strict");

const { normalizeEmail, isValidEmail, inFarm } = require("../src/controllers/caretakerController");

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
