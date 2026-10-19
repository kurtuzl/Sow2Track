const test = require("node:test");
const assert = require("node:assert/strict");

const { emailChangeProblem, actionBlockedFor } = require("../src/controllers/adminController");

test("change login email: only after a call to the SAVED phone or a code to the SAVED recovery email", () => {
  const owner = { email: "kurt@old.com", phone: "0917 123 4567", recovery_email: null };
  const ok = { newEmail: "kurt.new@gmail.com", confirmedBy: "phoneCall", notes: "called 0917…" };
  assert.equal(emailChangeProblem(ok, owner), null);
  assert.equal(emailChangeProblem({ ...ok, newEmail: "not-an-email" }, owner), "INVALID_EMAIL");
  assert.equal(emailChangeProblem({ ...ok, newEmail: " KURT@old.com " }, owner), "SAME_EMAIL");
  // Farm questions don't count — a caretaker knows those too.
  assert.equal(emailChangeProblem({ ...ok, confirmedBy: "farmName" }, owner), "NEED_CONFIRMATION");
  assert.equal(emailChangeProblem({ ...ok, confirmedBy: "recoveryEmailCode" }, owner), "NO_RECOVERY_EMAIL_SAVED");
  assert.equal(emailChangeProblem(ok, { ...owner, phone: null }), "NO_PHONE_SAVED");
  assert.equal(emailChangeProblem({ ...ok, notes: "  " }, owner), "NEED_NOTES");
});

test("the team never acts on itself or another team account", () => {
  assert.equal(actionBlockedFor(null, "a1"), "NOT_FOUND");
  assert.equal(actionBlockedFor({ uid: "a1", role: "Admin" }, "a1"), "TEAM_ACCOUNT");
  assert.equal(actionBlockedFor({ uid: "a2", role: "Admin" }, "a1"), "TEAM_ACCOUNT");
  assert.equal(actionBlockedFor({ uid: "o1", role: "Owner" }, "a1"), null);
  assert.equal(actionBlockedFor({ uid: "c1", role: "Caretaker" }, "a1"), null);
});
