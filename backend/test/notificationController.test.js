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
  evaluateMyFarrowingReminder,
  evaluateMyTaskReminder,
  evaluateMyTaskOverdue,
  evaluateMySowAttention,
  isTaskVisibleToCaretaker,
  daysBetween,
  manilaTodayString,
  inFarm,
  myCaretakerIds,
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

// Phase 4G — Task Reminder is now minute/hour-precise (`taskReminderMinutes`),
// computed from the task's exact dueDate+dueTime (+08:00), not the old
// whole-day `taskReminderDays` window. `today` (a date string) still only
// drives the untouched, whole-day Task Overdue check; `now` (a real instant)
// drives the reminder check. `SETTINGS` deliberately has no
// `taskReminderMinutes` so tests reusing it exercise the legacy-default path
// unless a test overrides it explicitly.

test("evaluateTaskNotification — upcoming reminder once now reaches the taskReminderMinutes trigger instant", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "Feed sows", sowId: null };
  const dueInstant = Date.parse("2026-01-02T09:00:00+08:00");
  const settings = { ...SETTINGS, taskReminderMinutes: 60 }; // 1 hour before
  const triggerAt = dueInstant - 60 * 60_000;

  assert.equal(
    evaluateTaskNotification(task, "task-1", settings, "2026-01-01", triggerAt - 60_000),
    null,
  ); // 1 minute before the trigger instant — too early

  const result = evaluateTaskNotification(task, "task-1", settings, "2026-01-01", triggerAt);
  assert.ok(result);
  assert.equal(result.eventKey, "taskReminder_task-1");
  assert.equal(result.notification.type, "taskReminder");
  assert.deepEqual(result.notification.data, { taskTitle: "Feed sows", days: 1 });

  // A late tick well after the trigger instant still fires it (no upper
  // bound) — a missed exact minute must not mean a lost reminder.
  assert.ok(evaluateTaskNotification(task, "task-1", settings, "2026-01-01", triggerAt + 5 * 60_000));
});

test("evaluateTaskNotification — 'at task time' (0 minutes) fires only once now reaches the exact due instant", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "Feed sows", sowId: null };
  const dueInstant = Date.parse("2026-01-02T09:00:00+08:00");
  const settings = { ...SETTINGS, taskReminderMinutes: 0 };

  assert.equal(
    evaluateTaskNotification(task, "task-1", settings, "2026-01-01", dueInstant - 1),
    null,
  );
  assert.ok(evaluateTaskNotification(task, "task-1", settings, "2026-01-01", dueInstant));
});

test("evaluateTaskNotification — missing taskReminderMinutes (legacy accounts) safely defaults to 15 (Requirement 20 — was 1440/1 day before), never reinterprets taskReminderDays as minutes", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "Feed sows", sowId: null };
  const dueInstant = Date.parse("2026-01-02T09:00:00+08:00");
  const defaultTrigger = dueInstant - 15 * 60_000;

  for (const legacyDays of [1, 2, 3]) {
    const legacySettings = { ...SETTINGS, taskReminderDays: legacyDays };
    delete legacySettings.taskReminderMinutes;
    assert.equal(
      evaluateTaskNotification(task, "task-1", legacySettings, "2026-01-01", defaultTrigger - 60_000),
      null,
      `taskReminderDays=${legacyDays} without taskReminderMinutes should not fire early`,
    );
    assert.ok(
      evaluateTaskNotification(task, "task-1", legacySettings, "2026-01-01", defaultTrigger),
      `taskReminderDays=${legacyDays} without taskReminderMinutes should default to a 15-minute trigger`,
    );
  }
});

test("evaluateTaskNotification — a stored 1440 (removed 'day before' option) safely normalizes to a 15-minute trigger", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "Feed sows", sowId: null };
  const dueInstant = Date.parse("2026-01-02T09:00:00+08:00");
  const settings = { ...SETTINGS, taskReminderMinutes: 1440 };
  const defaultTrigger = dueInstant - 15 * 60_000;

  assert.equal(
    evaluateTaskNotification(task, "task-1", settings, "2026-01-01", defaultTrigger - 60_000),
    null,
  );
  assert.ok(evaluateTaskNotification(task, "task-1", settings, "2026-01-01", defaultTrigger));
});

test("evaluateTaskNotification — no longer reads taskReminderDays at all (frozen/legacy field)", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "T", sowId: null };
  const dueInstant = Date.parse("2026-01-02T09:00:00+08:00");
  // A wide legacy taskReminderDays (3) must not cause an earlier trigger —
  // only taskReminderMinutes controls the reminder window now.
  const settings = { ...SETTINGS, taskReminderDays: 3, taskReminderMinutes: 60 };
  const triggerAt = dueInstant - 60 * 60_000;
  assert.equal(
    evaluateTaskNotification(task, "task-1", settings, "2026-01-01", triggerAt - 60_000),
    null,
  );
  assert.ok(evaluateTaskNotification(task, "task-1", settings, "2026-01-01", triggerAt));
});

test("evaluateTaskNotification — overdue once the due date has passed", () => {
  const task = { completed: false, dueDate: "2025-12-30", title: "Feed sows", sowId: null };
  const result = evaluateTaskNotification(task, "task-1", SETTINGS, "2026-01-01");
  assert.ok(result);
  assert.equal(result.eventKey, "taskOverdue_task-1");
  assert.equal(result.notification.type, "taskOverdue");
  assert.deepEqual(result.notification.data, { taskTitle: "Feed sows", dueDate: "2025-12-30" });
});

test("evaluateTaskNotification — an overdue task never also produces a Task Reminder, regardless of now", () => {
  const task = { completed: false, dueDate: "2025-12-30", title: "T", sowId: null };
  const settings = { ...SETTINGS, taskReminderMinutes: 1440 };
  // Even if `now` sits exactly where the reminder's own trigger instant would
  // be, the overdue branch (whole-day, `today` vs `dueDate`) short-circuits
  // first — Task Overdue alone owns this case, unchanged.
  const wouldBeTriggerInstant = Date.parse("2025-12-30T09:00:00+08:00") - 1440 * 60_000;
  const result = evaluateTaskNotification(task, "task-1", settings, "2026-01-01", wouldBeTriggerInstant);
  assert.equal(result.notification.type, "taskOverdue");
});

test("evaluateTaskNotification — reminder and overdue use different, stable event keys", () => {
  const dueInstant = Date.parse("2026-01-02T09:00:00+08:00");
  const upcoming = evaluateTaskNotification(
    { completed: false, dueDate: "2026-01-02", title: "T", sowId: null },
    "task-1",
    SETTINGS,
    "2026-01-01",
    dueInstant,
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

test("evaluateSowAttention — fires for high or medium risk, not low (Phase 11 — extended from high-only)", () => {
  const high = evaluateSowAttention(
    { riskLevel: "high", sowId: "sow-1", sowNumber: "SW-001", breedingId: "b1" },
    "assessment-1",
    SETTINGS,
  );
  assert.ok(high);
  assert.equal(high.eventKey, "sowAttention_assessment-1");
  assert.deepEqual(high.notification.data, { sowNumber: "SW-001", riskLevel: "high" });

  const medium = evaluateSowAttention(
    { riskLevel: "medium", sowId: "sow-1", sowNumber: "SW-001" },
    "assessment-1",
    SETTINGS,
  );
  assert.ok(medium);
  assert.deepEqual(medium.notification.data, { sowNumber: "SW-001", riskLevel: "medium" });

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

// ── Phase 10 — Caretaker notifications ──────────────────────────────────────
// Firestore-orchestration (generateMy*/getMyNotifications/farm-scoping via
// `.where("farmId", ...)`) is covered by the manual verification checklist in
// the implementation report, matching this file's existing convention for the
// Owner generate*/list functions above.

test("isTaskVisibleToCaretaker — visible when directly assigned", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: "caretaker-1", sowId: null }, "caretaker-1", false),
    true,
  );
});

test("isTaskVisibleToCaretaker — visible when tied to one of the caretaker's assigned sows", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: null, sowId: "sow-1" }, "caretaker-1", true),
    true,
  );
});

test("isTaskVisibleToCaretaker — not visible for another caretaker's unrelated task", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: "caretaker-2", sowId: null }, "caretaker-1", false),
    false,
  );
});

test("evaluateMyFarrowingReminder — fires only when the sow is assigned to this caretaker", () => {
  const breeding = {
    completed: false,
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2026-01-08",
    sowId: "sow-1",
    sowNumber: "SW-001",
  };
  const mine = evaluateMyFarrowingReminder(
    breeding, "breeding-1", SETTINGS, "2026-01-01", "caretaker-1", true,
  );
  assert.ok(mine);
  assert.equal(mine.eventKey, "myFarrowingReminder_caretaker-1_breeding-1");
  assert.equal(mine.notification.type, "farrowingReminder");
  assert.deepEqual(mine.notification.data, { sowNumber: "SW-001", days: 7 });

  const notMine = evaluateMyFarrowingReminder(
    breeding, "breeding-1", SETTINGS, "2026-01-01", "caretaker-1", false,
  );
  assert.equal(notMine, null);
});

test("evaluateMyFarrowingReminder — event key differs from the Owner's own eventKey for the same breeding", () => {
  const breeding = {
    completed: false,
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2026-01-08",
    sowId: "sow-1",
  };
  const owner = evaluateFarrowingReminder(breeding, "breeding-1", SETTINGS, "2026-01-01");
  const mine = evaluateMyFarrowingReminder(
    breeding, "breeding-1", SETTINGS, "2026-01-01", "caretaker-1", true,
  );
  assert.notEqual(owner.eventKey, mine.eventKey);
});

test("evaluateMyFarrowingReminder — respects prep window and preference like the Owner path", () => {
  const tooEarly = {
    completed: false, pregnancyStatus: "confirmed", expectedFarrowingDate: "2026-01-20", sowId: "sow-1",
  };
  assert.equal(
    evaluateMyFarrowingReminder(tooEarly, "b1", SETTINGS, "2026-01-01", "caretaker-1", true),
    null,
  );
  const off = { ...SETTINGS, farrowingReminders: false };
  const inWindow = {
    completed: false, pregnancyStatus: "confirmed", expectedFarrowingDate: "2026-01-02", sowId: "sow-1",
  };
  assert.equal(
    evaluateMyFarrowingReminder(inWindow, "b1", off, "2026-01-01", "caretaker-1", true),
    null,
  );
});

test("evaluateMyTaskReminder — fires only when visible to this caretaker", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "Feed sows", sowId: null };
  const dueInstant = Date.parse("2026-01-02T09:00:00+08:00");
  const visible = evaluateMyTaskReminder(task, "task-1", SETTINGS, "2026-01-01", "caretaker-1", true, dueInstant);
  assert.ok(visible);
  assert.equal(visible.eventKey, "myTaskReminder_caretaker-1_task-1");
  assert.equal(visible.notification.type, "taskReminder");

  const notVisible = evaluateMyTaskReminder(task, "task-1", SETTINGS, "2026-01-01", "caretaker-1", false, dueInstant);
  assert.equal(notVisible, null);
});

test("evaluateMyTaskReminder — respects the taskReminderMinutes trigger instant, and safely defaults to 15 when missing (Requirement 20 — was 1440)", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "Feed sows", sowId: null };
  const dueInstant = Date.parse("2026-01-02T09:00:00+08:00");
  const settings = { ...SETTINGS, taskReminderMinutes: 30 };
  const triggerAt = dueInstant - 30 * 60_000;

  assert.equal(
    evaluateMyTaskReminder(task, "task-1", settings, "2026-01-01", "caretaker-1", true, triggerAt - 1),
    null,
  );
  assert.ok(evaluateMyTaskReminder(task, "task-1", settings, "2026-01-01", "caretaker-1", true, triggerAt));

  const legacy = { ...SETTINGS };
  delete legacy.taskReminderMinutes;
  const defaultTrigger = dueInstant - 15 * 60_000;
  assert.ok(
    evaluateMyTaskReminder(task, "task-1", legacy, "2026-01-01", "caretaker-1", true, defaultTrigger),
  );

  // A stored 1440 (removed "day before" option) safely normalizes to 15.
  const staleFourteenForty = { ...SETTINGS, taskReminderMinutes: 1440 };
  assert.ok(
    evaluateMyTaskReminder(task, "task-1", staleFourteenForty, "2026-01-01", "caretaker-1", true, defaultTrigger),
  );
});

test("evaluateMyTaskReminder — never fires for an already-overdue task (that's evaluateMyTaskOverdue's job)", () => {
  const overdueTask = { completed: false, dueDate: "2025-12-30", title: "T", sowId: null };
  assert.equal(
    evaluateMyTaskReminder(overdueTask, "task-1", SETTINGS, "2026-01-01", "caretaker-1", true),
    null,
  );
});

test("evaluateMyTaskOverdue — fires only when visible to this caretaker and past due", () => {
  const task = { completed: false, dueDate: "2025-12-30", title: "Feed sows", sowId: null };
  const visible = evaluateMyTaskOverdue(task, "task-1", SETTINGS, "2026-01-01", "caretaker-1", true);
  assert.ok(visible);
  assert.equal(visible.eventKey, "myTaskOverdue_caretaker-1_task-1");
  assert.equal(visible.notification.type, "taskOverdue");

  const notVisible = evaluateMyTaskOverdue(task, "task-1", SETTINGS, "2026-01-01", "caretaker-1", false);
  assert.equal(notVisible, null);
});

test("evaluateMyTaskOverdue — never fires for a not-yet-due task", () => {
  const upcoming = { completed: false, dueDate: "2026-01-02", title: "T", sowId: null };
  assert.equal(
    evaluateMyTaskOverdue(upcoming, "task-1", SETTINGS, "2026-01-01", "caretaker-1", true),
    null,
  );
});

test("evaluateMyTaskReminder/evaluateMyTaskOverdue — disabled preference silences both", () => {
  const off = { ...SETTINGS, taskReminders: false };
  assert.equal(
    evaluateMyTaskReminder(
      { completed: false, dueDate: "2026-01-01", title: "T", sowId: null },
      "task-1", off, "2026-01-01", "caretaker-1", true,
    ),
    null,
  );
  assert.equal(
    evaluateMyTaskOverdue(
      { completed: false, dueDate: "2025-12-01", title: "T", sowId: null },
      "task-1", off, "2026-01-01", "caretaker-1", true,
    ),
    null,
  );
});

test("evaluateMySowAttention — fires only for high risk on a sow assigned to this caretaker", () => {
  const data = { riskLevel: "high", sowId: "sow-1", sowNumber: "SW-001" };
  const mine = evaluateMySowAttention(data, "assessment-1", SETTINGS, "caretaker-1", true);
  assert.ok(mine);
  assert.equal(mine.eventKey, "mySowAttention_caretaker-1_assessment-1");
  assert.equal(mine.notification.type, "sowAttention");

  const notMine = evaluateMySowAttention(data, "assessment-1", SETTINGS, "caretaker-1", false);
  assert.equal(notMine, null);

  const notHighRisk = evaluateMySowAttention(
    { riskLevel: "medium", sowId: "sow-1" }, "assessment-1", SETTINGS, "caretaker-1", true,
  );
  assert.equal(notHighRisk, null);
});

test("evaluateMySowAttention — event key differs from the Owner's own eventKey for the same assessment", () => {
  const data = { riskLevel: "high", sowId: "sow-1", sowNumber: "SW-001" };
  const owner = evaluateSowAttention(data, "assessment-1", SETTINGS);
  const mine = evaluateMySowAttention(data, "assessment-1", SETTINGS, "caretaker-1", true);
  assert.notEqual(owner.eventKey, mine.eventKey);
});

test("evaluateMySowAttention — different caretakers get different, independent event keys for the same assessment", () => {
  const data = { riskLevel: "high", sowId: "sow-1", sowNumber: "SW-001" };
  const a = evaluateMySowAttention(data, "assessment-1", SETTINGS, "caretaker-1", true);
  const b = evaluateMySowAttention(data, "assessment-1", SETTINGS, "caretaker-2", true);
  assert.notEqual(a.eventKey, b.eventKey);
});

// ── Phase 12 — pending-invitation notification access ───────────────────────

test("myCaretakerIds — a pending invitation already linked to this uid grants access", () => {
  const candidates = [{ id: "inv-1", status: "pending", caretakerUid: "uid-1", email: "maria@farm.com" }];
  assert.deepEqual(myCaretakerIds(candidates, "uid-1", "maria@farm.com"), ["inv-1"]);
});

test("myCaretakerIds — a pending invitation not yet linked grants access by matching profile email", () => {
  const candidates = [{ id: "inv-1", status: "pending", caretakerUid: null, email: "maria@farm.com" }];
  assert.deepEqual(myCaretakerIds(candidates, "uid-1", "maria@farm.com"), ["inv-1"]);
});

test("myCaretakerIds — an active relationship linked to this uid still grants access (unchanged)", () => {
  const candidates = [{ id: "c-1", status: "active", caretakerUid: "uid-1", email: "maria@farm.com" }];
  assert.deepEqual(myCaretakerIds(candidates, "uid-1", "maria@farm.com"), ["c-1"]);
});

test("myCaretakerIds — another Caretaker's invitation (different uid, different email) never grants access", () => {
  const candidates = [{ id: "inv-1", status: "pending", caretakerUid: "other-uid", email: "other@farm.com" }];
  assert.deepEqual(myCaretakerIds(candidates, "uid-1", "maria@farm.com"), []);
});

test("myCaretakerIds — a not-yet-linked invitation for a DIFFERENT email never grants access purely by uid", () => {
  const candidates = [{ id: "inv-1", status: "pending", caretakerUid: null, email: "someoneelse@farm.com" }];
  assert.deepEqual(myCaretakerIds(candidates, "uid-1", "maria@farm.com"), []);
});

test("myCaretakerIds — declined relationships never grant access, even when uid or email match", () => {
  const linkedDeclined = { id: "inv-1", status: "declined", caretakerUid: "uid-1", email: "maria@farm.com" };
  const unlinkedDeclined = { id: "inv-2", status: "declined", caretakerUid: null, email: "maria@farm.com" };
  assert.deepEqual(myCaretakerIds([linkedDeclined, unlinkedDeclined], "uid-1", "maria@farm.com"), []);
});

test("myCaretakerIds — multiple pending invitations on different farms remain separately identifiable", () => {
  const farmA = { id: "inv-a", status: "pending", caretakerUid: "uid-1", email: "maria@farm.com" };
  const farmB = { id: "inv-b", status: "pending", caretakerUid: null, email: "maria@farm.com" };
  const result = myCaretakerIds([farmA, farmB], "uid-1", "maria@farm.com");
  assert.equal(result.length, 2);
  assert.ok(result.includes("inv-a"));
  assert.ok(result.includes("inv-b"));
});

test("myCaretakerIds — no relationship at all returns an empty list", () => {
  assert.deepEqual(myCaretakerIds([], "uid-1", "maria@farm.com"), []);
});
