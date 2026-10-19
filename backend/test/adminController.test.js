const test = require("node:test");
const assert = require("node:assert/strict");

const { emailChangeProblem, actionBlockedFor } = require("../src/controllers/adminController");

test("change login email: a real new email, two identity checks and notes", () => {
  const ok = { newEmail: "kurt.new@gmail.com", checks: ["farmName", "phoneCall"], notes: "called 0917…" };
  assert.equal(emailChangeProblem(ok, "kurt@old.com"), null);
  assert.equal(emailChangeProblem({ ...ok, newEmail: "not-an-email" }, "kurt@old.com"), "INVALID_EMAIL");
  assert.equal(emailChangeProblem({ ...ok, newEmail: " KURT@old.com " }, "kurt@old.com"), "SAME_EMAIL");
  // The same check twice, or made-up ones, don't count.
  assert.equal(emailChangeProblem({ ...ok, checks: ["farmName", "farmName", "guess"] }, "kurt@old.com"), "NEED_TWO_CHECKS");
  assert.equal(emailChangeProblem({ ...ok, notes: "  " }, "kurt@old.com"), "NEED_NOTES");
});

test("the team never acts on itself or another team account", () => {
  assert.equal(actionBlockedFor(null, "a1"), "NOT_FOUND");
  assert.equal(actionBlockedFor({ uid: "a1", role: "Admin" }, "a1"), "TEAM_ACCOUNT");
  assert.equal(actionBlockedFor({ uid: "a2", role: "Admin" }, "a1"), "TEAM_ACCOUNT");
  assert.equal(actionBlockedFor({ uid: "o1", role: "Owner" }, "a1"), null);
  assert.equal(actionBlockedFor({ uid: "c1", role: "Caretaker" }, "a1"), null);
});
