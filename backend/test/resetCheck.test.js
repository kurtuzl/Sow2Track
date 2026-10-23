// Forgot password check: the screen learns only whether the email has an
// account (and if it's a caretaker's), and a device can ask only a few times
// a minute.

const test = require("node:test");
const assert = require("node:assert/strict");

const { resetCheckStatus, createLimiter, clientKeyOf } = require("../src/controllers/resetCheckController");

test("what the screen is told", () => {
  assert.equal(resetCheckStatus(null), "not-registered");
  assert.equal(resetCheckStatus({ disabled: false, role: "Owner" }), "ok");
  assert.equal(resetCheckStatus({ disabled: false, role: "Admin" }), "ok");
  assert.equal(resetCheckStatus({ disabled: false, role: "Caretaker" }), "caretaker");
  assert.equal(resetCheckStatus({ disabled: true, role: "Owner" }), "disabled");
  // Signed up but no profile yet: still an account.
  assert.equal(resetCheckStatus({ disabled: false, role: null }), "ok");
});

test("5 checks a minute per device, then it waits", () => {
  const limiter = createLimiter(5, 60_000);
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i++) assert.equal(limiter.allow("phone-a", t0 + i), true);
  assert.equal(limiter.allow("phone-a", t0 + 10), false);
  assert.equal(limiter.allow("phone-b", t0 + 10), true); // another device is not affected
  assert.equal(limiter.allow("phone-a", t0 + 61_000), true); // a minute later
});

test("the device is told apart behind the hosting proxy", () => {
  assert.equal(clientKeyOf({ headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" }, ip: "10.0.0.1" }), "203.0.113.5");
  assert.equal(clientKeyOf({ headers: {}, ip: "127.0.0.1" }), "127.0.0.1");
});
