// Phase 4 — Caretaker Home read-path (/api/sows/mine, /api/breedings/mine,
// /api/health-assessments/mine) unit tests. Only the pure filter functions
// each new endpoint relies on are exercised directly (no Firestore
// connection), matching this codebase's established precedent — the
// Firestore-orchestrating handlers themselves (which resolve the caller's
// own caretaker doc, then apply these exact filters) are covered by the
// manual verification checklist in the implementation report instead.

const test = require("node:test");
const assert = require("node:assert/strict");

const { filterMySows } = require("../src/controllers/sowController");
const { filterMyBreedings } = require("../src/controllers/breedingController");
const { filterMyAssessments } = require("../src/controllers/healthAssessmentController");

test("filterMySows — zero assigned sows", () => {
  const sows = [
    { id: "s1", assignedTo: null },
    { id: "s2", assignedTo: "other-caretaker" },
  ];
  assert.deepEqual(filterMySows(sows, "caretaker-1"), []);
});

test("filterMySows — one assigned sow", () => {
  const sows = [
    { id: "s1", assignedTo: "caretaker-1" },
    { id: "s2", assignedTo: "other-caretaker" },
  ];
  assert.deepEqual(filterMySows(sows, "caretaker-1").map((s) => s.id), ["s1"]);
});

test("filterMySows — multiple assigned sows, another caretaker's excluded", () => {
  const sows = [
    { id: "s1", assignedTo: "caretaker-1" },
    { id: "s2", assignedTo: "caretaker-2" },
    { id: "s3", assignedTo: "caretaker-1" },
    { id: "s4", assignedTo: null },
  ];
  assert.deepEqual(
    filterMySows(sows, "caretaker-1").map((s) => s.id),
    ["s1", "s3"],
  );
});

test("filterMyBreedings — only breedings for my assigned sows", () => {
  const mySowIds = new Set(["s1", "s3"]);
  const breedings = [
    { id: "b1", sowId: "s1" },
    { id: "b2", sowId: "s2" },
    { id: "b3", sowId: "s3" },
  ];
  assert.deepEqual(
    filterMyBreedings(breedings, mySowIds).map((b) => b.id),
    ["b1", "b3"],
  );
});

test("filterMyBreedings — empty sow set excludes everything", () => {
  const breedings = [{ id: "b1", sowId: "s1" }];
  assert.deepEqual(filterMyBreedings(breedings, new Set()), []);
});

test("filterMyAssessments — filters by the assessment's own stored sowId, not breedingId", () => {
  const mySowIds = new Set(["s1"]);
  const assessments = [
    // Same breedingId reused across sows on purpose — the filter must key off
    // sowId, never breedingId, per the approved security invariant.
    { id: "a1", sowId: "s1", breedingId: "shared-b" },
    { id: "a2", sowId: "s2", breedingId: "shared-b" },
  ];
  assert.deepEqual(
    filterMyAssessments(assessments, mySowIds).map((a) => a.id),
    ["a1"],
  );
});

test("filterMyAssessments — another caretaker's sow assessments are excluded", () => {
  const mySowIds = new Set(["s1"]);
  const assessments = [
    { id: "a1", sowId: "s1" },
    { id: "a2", sowId: "s2" },
    { id: "a3", sowId: "s1" },
  ];
  assert.deepEqual(
    filterMyAssessments(assessments, mySowIds).map((a) => a.id),
    ["a1", "a3"],
  );
});
