// Phase 4 — notification generator tests (timing, idempotency-key
// determinism, preference gating, scoping). Uses Node's built-in test runner
// (`node --test`) so no new dependency is added to the backend.
//
// These exercise the pure `evaluate*` functions exported by
// notificationController.js directly — no Firestore connection is created,
// so this suite never touches real data and needs no test project/emulator.
// Firestore-orchestration code (the `generate*`/`listNotifications` functions
// that call `.get()`/`.set()`) is covered by the manual verification checklist
// in the Phase 4 report instead, since this backend has no test-double for
// firebase-admin and adding one is outside the approved Phase 4 scope.

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  evaluateFarrowingReminder,
  evaluateTaskNotification,
  evaluateSowAttention,
  daysBetween,
  manilaTodayString,
  inFarm,
} = require("../src/controllers/notificationController");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };

const SETTINGS = {
  farrowingReminders: true,
  taskReminders: true,
  sowAttentionAlerts: true,
  caretakerActivity: true,
  farrowingPrepDays: 7,
  taskReminderDays: 1,
};

test("daysBetween — whole-day difference, both directions", () => {
  assert.equal(daysBetween("2026-01-01", "2026-01-08"), 7);
  assert.equal(daysBetween("2026-01-08", "2026-01-01"), -7);
  assert.equal(daysBetween("2026-01-01", "2026-01-01"), 0);
});

test("daysBetween — returns null for unparseable dates", () => {
  assert.equal(daysBetween("not-a-date", "2026-01-01"), null);
});

test("manilaTodayString — returns a YYYY-MM-DD string", () => {
  assert.match(manilaTodayString(), /^\d{4}-\d{2}-\d{2}$/);
});

test("inFarm — matches only when both farmId and ownerId match the request", () => {
  assert.equal(inFarm({ farmId: "farm-1", ownerId: "owner-1" }, REQ), true);
  assert.equal(inFarm({ farmId: "farm-2", ownerId: "owner-1" }, REQ), false);
  assert.equal(inFarm({ farmId: "farm-1", ownerId: "owner-2" }, REQ), false);
  assert.equal(inFarm(null, REQ), null);
});

test("evaluateFarrowingReminder — fires within the configured prep window", () => {
  const breeding = {
    completed: false,
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2026-01-08",
    sowId: "sow-1",
    sowNumber: "SW-001",
  };
  const result = evaluateFarrowingReminder(breeding, "breeding-1", SETTINGS, "2026-01-01");
  assert.ok(result);
  assert.equal(result.eventKey, "farrowingReminder_breeding-1");
  assert.equal(result.notification.type, "farrowingReminder");
  assert.equal(result.notification.sowId, "sow-1");
  assert.equal(result.notification.breedingId, "breeding-1");
  assert.deepEqual(result.notification.data, { sowNumber: "SW-001", days: 7 });
});

test("evaluateFarrowingReminder — same event key regardless of how many times it is evaluated", () => {
  const breeding = {
    completed: false,
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2026-01-03",
    sowId: "sow-1",
    sowNumber: "SW-001",
  };
  const first = evaluateFarrowingReminder(breeding, "breeding-1", SETTINGS, "2026-01-01");
  const second = evaluateFarrowingReminder(breeding, "breeding-1", SETTINGS, "2026-01-02");
  assert.equal(first.eventKey, second.eventKey);
});

test("evaluateFarrowingReminder — silent outside the prep window", () => {
  const breeding = {
    completed: false,
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2026-01-20",
    sowId: "sow-1",
  };
  // 19 days away, farrowingPrepDays is 7 — too early.
  assert.equal(evaluateFarrowingReminder(breeding, "b1", SETTINGS, "2026-01-01"), null);
});

test("evaluateFarrowingReminder — silent once the date has already passed", () => {
  const breeding = {
    completed: false,
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2025-12-25",
    sowId: "sow-1",
  };
  assert.equal(evaluateFarrowingReminder(breeding, "b1", SETTINGS, "2026-01-01"), null);
});

test("evaluateFarrowingReminder — respects the caller's farrowingPrepDays, not the default", () => {
  const breeding = {
    completed: false,
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2026-01-11",
    sowId: "sow-1",
  };
  const tight = { ...SETTINGS, farrowingPrepDays: 3 };
  assert.equal(evaluateFarrowingReminder(breeding, "b1", tight, "2026-01-01"), null);

  const wide = { ...SETTINGS, farrowingPrepDays: 14 };
  assert.ok(evaluateFarrowingReminder(breeding, "b1", wide, "2026-01-01"));
});

test("evaluateFarrowingReminder — disabled preference produces nothing", () => {
  const breeding = {
    completed: false,
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2026-01-02",
    sowId: "sow-1",
  };
  const off = { ...SETTINGS, farrowingReminders: false };
  assert.equal(evaluateFarrowingReminder(breeding, "b1", off, "2026-01-01"), null);
});

test("evaluateFarrowingReminder — ignores completed or non-confirmed breedings", () => {
  const base = {
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2026-01-02",
    sowId: "sow-1",
  };
  assert.equal(
    evaluateFarrowingReminder({ ...base, completed: true }, "b1", SETTINGS, "2026-01-01"),
    null,
  );
  assert.equal(
    evaluateFarrowingReminder(
      { ...base, completed: false, pregnancyStatus: "pending" },
      "b1",
      SETTINGS,
      "2026-01-01",
    ),
    null,
  );
});

test("evaluateTaskNotification — upcoming reminder within taskReminderDays", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "Feed sows", sowId: null };
  const result = evaluateTaskNotification(task, "task-1", SETTINGS, "2026-01-01");
  assert.ok(result);
  assert.equal(result.eventKey, "taskReminder_task-1");
  assert.equal(result.notification.type, "taskReminder");
  assert.deepEqual(result.notification.data, { taskTitle: "Feed sows", days: 1 });
});

test("evaluateTaskNotification — overdue once the due date has passed", () => {
  const task = { completed: false, dueDate: "2025-12-30", title: "Feed sows", sowId: null };
  const result = evaluateTaskNotification(task, "task-1", SETTINGS, "2026-01-01");
  assert.ok(result);
  assert.equal(result.eventKey, "taskOverdue_task-1");
  assert.equal(result.notification.type, "taskOverdue");
  assert.deepEqual(result.notification.data, { taskTitle: "Feed sows", dueDate: "2025-12-30" });
});

test("evaluateTaskNotification — reminder and overdue use different, stable event keys", () => {
  const upcoming = evaluateTaskNotification(
    { completed: false, dueDate: "2026-01-02", title: "T", sowId: null },
    "task-1",
    SETTINGS,
    "2026-01-01",
  );
  const overdue = evaluateTaskNotification(
    { completed: false, dueDate: "2025-12-30", title: "T", sowId: null },
    "task-1",
    SETTINGS,
    "2026-01-01",
  );
  assert.notEqual(upcoming.eventKey, overdue.eventKey);
});

test("evaluateTaskNotification — completed tasks never notify", () => {
  const task = { completed: true, dueDate: "2025-12-01", title: "Done", sowId: null };
  assert.equal(evaluateTaskNotification(task, "task-1", SETTINGS, "2026-01-01"), null);
});

test("evaluateTaskNotification — disabled preference silences both reminder and overdue", () => {
  const off = { ...SETTINGS, taskReminders: false };
  assert.equal(
    evaluateTaskNotification(
      { completed: false, dueDate: "2026-01-01", title: "T", sowId: null },
      "task-1",
      off,
      "2026-01-01",
    ),
    null,
  );
  assert.equal(
    evaluateTaskNotification(
      { completed: false, dueDate: "2025-12-01", title: "T", sowId: null },
      "task-1",
      off,
      "2026-01-01",
    ),
    null,
  );
});

test("evaluateTaskNotification — respects the caller's taskReminderDays", () => {
  const task = { completed: false, dueDate: "2026-01-03", title: "T", sowId: null };
  assert.equal(evaluateTaskNotification(task, "task-1", SETTINGS, "2026-01-01"), null); // 2 days out, pref is 1
  const wide = { ...SETTINGS, taskReminderDays: 3 };
  assert.ok(evaluateTaskNotification(task, "task-1", wide, "2026-01-01"));
});

test("evaluateSowAttention — fires only for high risk", () => {
  const high = evaluateSowAttention(
    { riskLevel: "high", sowId: "sow-1", sowNumber: "SW-001", breedingId: "b1" },
    "assessment-1",
    SETTINGS,
  );
  assert.ok(high);
  assert.equal(high.eventKey, "sowAttention_assessment-1");
  assert.deepEqual(high.notification.data, { sowNumber: "SW-001" });

  assert.equal(
    evaluateSowAttention({ riskLevel: "medium", sowId: "sow-1" }, "assessment-1", SETTINGS),
    null,
  );
  assert.equal(
    evaluateSowAttention({ riskLevel: "low", sowId: "sow-1" }, "assessment-1", SETTINGS),
    null,
  );
});

test("evaluateSowAttention — disabled preference produces nothing", () => {
  const off = { ...SETTINGS, sowAttentionAlerts: false };
  assert.equal(
    evaluateSowAttention({ riskLevel: "high", sowId: "sow-1" }, "assessment-1", off),
    null,
  );
});

test("evaluateSowAttention — same event key regardless of how many times it is evaluated", () => {
  const data = { riskLevel: "high", sowId: "sow-1", sowNumber: "SW-001" };
  const first = evaluateSowAttention(data, "assessment-1", SETTINGS);
  const second = evaluateSowAttention(data, "assessment-1", SETTINGS);
  assert.equal(first.eventKey, second.eventKey);
});
