// Farm bootstrap (Issue 13) unit tests. Follows the same approach as every
// other *.test.js in this project: only the pure function exported by
// farmContext.js is exercised directly (no Firestore connection), since this
// backend has no test-double for firebase-admin. `ensureOwnerFarm` itself is
// Firestore-orchestrating (a transaction) and is covered by the manual
// verification checklist instead.

const test = require("node:test");
const assert = require("node:assert/strict");

const { resolveInitialFarmName } = require("../src/utils/farmContext");

test("resolveInitialFarmName — uses the supplied farm name when present", () => {
  assert.equal(resolveInitialFarmName("Kurt's Pig Farm"), "Kurt's Pig Farm");
});

test("resolveInitialFarmName — trims surrounding whitespace", () => {
  assert.equal(resolveInitialFarmName("  Green Valley Farm  "), "Green Valley Farm");
});

test("resolveInitialFarmName — falls back to \"Main Farm\" when missing", () => {
  assert.equal(resolveInitialFarmName(undefined), "Main Farm");
  assert.equal(resolveInitialFarmName(null), "Main Farm");
});

test("resolveInitialFarmName — falls back to \"Main Farm\" for an empty string", () => {
  assert.equal(resolveInitialFarmName(""), "Main Farm");
});

test("resolveInitialFarmName — falls back to \"Main Farm\" for a whitespace-only string", () => {
  assert.equal(resolveInitialFarmName("   "), "Main Farm");
});

test("resolveInitialFarmName — falls back to \"Main Farm\" for a non-string value", () => {
  assert.equal(resolveInitialFarmName(42), "Main Farm");
  assert.equal(resolveInitialFarmName({}), "Main Farm");
});
