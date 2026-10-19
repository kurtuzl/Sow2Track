// Shared Caretaker access/authorization module — pure-function tests only.
// No sow assignment any more (2026-10-18): every active caretaker works on
// the whole farm; the Owner gives work per job. findMyActiveCaretaker is a
// single-query read exercised through the controller tests.

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  isFarmSow,
  canViewSow,
  isAssignedSow,
  canSubmitHealthAssessment,
  canRecordFarrowing,
  isTaskVisibleToCaretaker,
} = require("../src/utils/caretakerAccess");

const CARETAKER = { id: "c1", farm_id: "farm-1" };
const SOW = { farm_id: "farm-1", archived: false };
const TODAY = "2026-10-18";

// ── FARM: any non-archived sow of their farm ─────────────────────────────

test("isFarmSow / canViewSow — any non-archived sow of the caretaker's farm (assigned or not)", () => {
  assert.equal(isFarmSow(SOW, CARETAKER), true);
  assert.equal(canViewSow({ ...SOW, assigned_to: null }, CARETAKER), true);
  assert.equal(canViewSow({ ...SOW, assigned_to: "someone-else" }, CARETAKER), true);
});

test("canViewSow — false for another farm's sow, an archived sow, or a missing row", () => {
  assert.equal(canViewSow({ farm_id: "farm-2", archived: false }, CARETAKER), false);
  assert.equal(canViewSow({ farm_id: "farm-1", archived: true }, CARETAKER), false);
  assert.equal(canViewSow(null, CARETAKER), false);
  assert.equal(canViewSow(SOW, null), false);
  // A row without farm_id never passes (callers must select it).
  assert.equal(canViewSow({ assigned_to: "c1" }, CARETAKER), false);
});

test("isAssignedSow / canSubmitHealthAssessment — same rule as the farm (kept names)", () => {
  assert.equal(isAssignedSow(SOW, CARETAKER), true);
  assert.equal(canSubmitHealthAssessment(SOW, CARETAKER), true);
  assert.equal(canSubmitHealthAssessment({ farm_id: "farm-2", archived: false }, CARETAKER), false);
});

// ── FARROWING: the picked caretaker — or anyone once she's close ─────────

const breeding = (over) => ({
  completed: false,
  pregnancy_status: "confirmed",
  expected_farrowing_date: "2026-12-01",
  farrowing_caretaker_id: null,
  ...over,
});

test("canRecordFarrowing — the caretaker the Owner picked to farrow her", () => {
  assert.equal(canRecordFarrowing(SOW, CARETAKER, breeding({ farrowing_caretaker_id: "c1" }), TODAY), true);
});

test("canRecordFarrowing — not picked and not yet close: the Owner (or the picked one) records it", () => {
  assert.equal(canRecordFarrowing(SOW, CARETAKER, breeding({ farrowing_caretaker_id: null }), TODAY), false);
  assert.equal(canRecordFarrowing(SOW, CARETAKER, breeding({ farrowing_caretaker_id: "c2" }), TODAY), false);
  assert.equal(canRecordFarrowing(SOW, CARETAKER, null, TODAY), false);
});

test("canRecordFarrowing — only the one given it: never 'open to all', even close to her date or late", () => {
  const close = breeding({ expected_farrowing_date: "2026-10-20", farrowing_caretaker_id: "c2" });
  const late = breeding({ expected_farrowing_date: "2026-10-10" });
  assert.equal(canRecordFarrowing(SOW, CARETAKER, close, TODAY), false);
  assert.equal(canRecordFarrowing(SOW, CARETAKER, late, TODAY), false);
  assert.equal(canRecordFarrowing(SOW, CARETAKER, { ...close, farrowing_caretaker_id: "c1" }, TODAY), true);
});

test("canRecordFarrowing — never on another farm or an archived sow", () => {
  const mine = breeding({ farrowing_caretaker_id: "c1" });
  assert.equal(canRecordFarrowing({ farm_id: "farm-2", archived: false }, CARETAKER, mine, TODAY), false);
  assert.equal(canRecordFarrowing({ farm_id: "farm-1", archived: true }, CARETAKER, mine, TODAY), false);
});

// ── TASKS: the ones given to them ────────────────────────────────────────

test("isTaskVisibleToCaretaker — visible when given to this caretaker (snake_case row or camelCase object)", () => {
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "c1", sow_id: null }, CARETAKER), true);
  assert.equal(isTaskVisibleToCaretaker({ assignedTo: "c1", sowId: null }, CARETAKER), true);
});

test("isTaskVisibleToCaretaker — another caretaker's task, or an unassigned (the Owner's) one, is never visible", () => {
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "someone-else", sow_id: "s1" }, CARETAKER, true), false);
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: null, sow_id: "s1", created_by: "o1", owner_id: "o1" }, CARETAKER, true), false);
  assert.equal(isTaskVisibleToCaretaker({ assignedTo: null, sowId: "s1" }, CARETAKER, true), false);
});

test("isTaskVisibleToCaretaker — false for a missing task or caretaker", () => {
  assert.equal(isTaskVisibleToCaretaker(null, CARETAKER), false);
  assert.equal(isTaskVisibleToCaretaker({ assigned_to: "c1" }, null), false);
});
