// Migration-script unit tests. Follows the same approach as
// sowController.test.js/caretakerController.test.js: only pure exported
// helpers are exercised directly (no Firestore/Postgres connection — the
// script's require("../src/config/firebase") initializes the Admin SDK as a
// side effect, same as every controller test file, but makes no network
// call at require time). Requiring the module does not run the migration:
// main() only runs when the script is executed directly (require.main guard).

const test = require("node:test");
const assert = require("node:assert/strict");

const { hasWhitespace, isValidCalendarDate } = require("../scripts/migrate-to-postgres");

test("hasWhitespace — false for a normal Firebase Auth UID", () => {
  assert.equal(hasWhitespace("Tqs5CfaX75dr9cbtJwTK5NGoT9G3"), false);
});

test("hasWhitespace — true for a UID with trailing spaces", () => {
  assert.equal(hasWhitespace("Tqs5CfaX75dr9cbtJwTK5NGoT9G3  "), true);
});

test("hasWhitespace — true for a UID with leading spaces", () => {
  assert.equal(hasWhitespace("  Tqs5CfaX75dr9cbtJwTK5NGoT9G3"), true);
});

test("hasWhitespace — true for a UID with an internal space", () => {
  assert.equal(hasWhitespace("Tqs5Cfa X75dr9cbtJwTK5NGoT9G3"), true);
});

test("hasWhitespace — true for a UID containing a tab or newline", () => {
  assert.equal(hasWhitespace("Tqs5CfaX75dr9cbtJwTK5NGoT9G3\t"), true);
  assert.equal(hasWhitespace("Tqs5CfaX75dr9cbtJwTK5NGoT9G3\n"), true);
});

test("hasWhitespace — false for an empty string (not whitespace, just empty)", () => {
  assert.equal(hasWhitespace(""), false);
});

test("isValidCalendarDate — true for a real calendar date", () => {
  assert.equal(isValidCalendarDate("2026-09-04"), true);
});

test("isValidCalendarDate — false for a malformed date string", () => {
  assert.equal(isValidCalendarDate("2026/09/04"), false);
  assert.equal(isValidCalendarDate("not-a-date"), false);
});

test("isValidCalendarDate — false for an out-of-range calendar date", () => {
  assert.equal(isValidCalendarDate("2026-13-40"), false);
});
