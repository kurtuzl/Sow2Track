// notificationController (PostgreSQL) tests. The pure `evaluate*`/`myCaretakerIds`/
// `isTaskVisibleToCaretaker` functions are exercised directly (unchanged from
// the Firestore version — they operate on plain camelCase objects the
// handlers construct, not raw rows, so no storage-shape change was needed).
// Handler-level tests below stub pool.query (a response queue consumed in
// call order). No real database connection is made — this controller is pure
// PostgreSQL now (the notificationSettings lookup read Firestore while
// userController.js was unmigrated; it now reads users.notification_settings).

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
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
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getMyNotifications,
  markMyNotificationRead,
  markAllMyNotificationsRead,
  generateFarrowingReminders,
} = require("../src/controllers/notificationController");

function queuePool(responses) {
  let i = 0;
  const calls = [];
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    const next = responses[i++];
    if (next instanceof Error) throw next;
    return next;
  };
  return calls;
}

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

const NOTIFICATION_ROW = {
  id: "n1",
  event_key: null,
  type: "taskAssigned",
  farm_id: "farm-1",
  owner_id: "owner-1",
  caretaker_id: null,
  sow_id: null,
  breeding_id: null,
  task_id: "t1",
  health_assessment_id: null,
  data: { taskTitle: "Feed sows" },
  read: false,
  read_at: null,
  created_at: new Date("2026-03-01T00:00:00.000Z"),
};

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

test("inFarm — matches only when both farm_id and owner_id match the request", () => {
  assert.equal(inFarm({ farm_id: "farm-1", owner_id: "owner-1" }, REQ), true);
  assert.equal(inFarm({ farm_id: "farm-2", owner_id: "owner-1" }, REQ), false);
  assert.equal(inFarm({ farm_id: "farm-1", owner_id: "owner-2" }, REQ), false);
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
  assert.deepEqual(result.notification.data, { sowNumber: "SW-001", days: 7, dueDate: "2026-01-08" });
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

test("evaluateFarrowingReminder — 7 days before, on the day, and once if she's late (each its own key)", () => {
  const breeding = {
    completed: false,
    pregnancyStatus: "confirmed",
    expectedFarrowingDate: "2025-12-25",
    sowId: "sow-1",
  };
  const soon = evaluateFarrowingReminder(breeding, "b1", SETTINGS, "2025-12-20");
  assert.equal(soon.eventKey, "farrowingReminder_b1");
  const today = evaluateFarrowingReminder(breeding, "b1", SETTINGS, "2025-12-25");
  assert.equal(today.eventKey, "farrowingReminder_b1_today");
  assert.equal(today.notification.data.days, 0);
  const late = evaluateFarrowingReminder(breeding, "b1", SETTINGS, "2026-01-01");
  assert.equal(late.eventKey, "farrowingReminder_b1_late");
  assert.equal(late.notification.type, "farrowingReminder");
  assert.equal(late.notification.data.days, -7);
  // Once farrowed: nothing.
  assert.equal(evaluateFarrowingReminder({ ...breeding, completed: true }, "b1", SETTINGS, "2026-01-01"), null);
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
  assert.deepEqual(result.notification.data, { taskTitle: "Feed sows", days: 1, dueDate: "2026-01-02", dueTime: null });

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
  assert.deepEqual(result.notification.data, { taskTitle: "Feed sows", dueDate: "2025-12-30", dueTime: null });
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
  assert.deepEqual(high.notification.data, { sowNumber: "SW-001", riskLevel: "high", checkedBy: "" });

  const medium = evaluateSowAttention(
    { riskLevel: "medium", sowId: "sow-1", sowNumber: "SW-001" },
    "assessment-1",
    SETTINGS,
  );
  assert.ok(medium);
  assert.deepEqual(medium.notification.data, { sowNumber: "SW-001", riskLevel: "medium", checkedBy: "" });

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

test("isTaskVisibleToCaretaker — only tasks given to them get their reminders (no sow linkage any more)", () => {
  assert.equal(isTaskVisibleToCaretaker({ assignedTo: "caretaker-1", sowId: "sow-1" }, "caretaker-1", true), true);
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: null, sowId: "sow-1", createdBy: "ct-uid", ownerId: "o1" }, "caretaker-1", true),
    false,
  );
  // The Owner's own ("Me") task: no reminders for the sow's caretaker.
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: null, sowId: "sow-1", createdBy: "o1", ownerId: "o1" }, "caretaker-1", true),
    false,
  );
});

test("isTaskVisibleToCaretaker — not visible for another caretaker's unrelated task", () => {
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: "caretaker-2", sowId: null }, "caretaker-1", false),
    false,
  );
});

test("isTaskVisibleToCaretaker — Phase 1 fix: a task explicitly assigned to ANOTHER caretaker never leaks via sow linkage, so generateMyTaskNotifications can never notify the wrong caretaker about it", () => {
  // Task T-001 is explicitly assigned to Caretaker B, and linked to a sow
  // that happens to be assigned to Caretaker A (sowIsMine=true for A). Under
  // the pre-Phase-1 OR rule this incorrectly evaluated to visible=true for A,
  // which generateMyTaskNotifications would then have used to generate a
  // reminder/overdue notification for A about B's task.
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: "caretaker-B", sowId: "sow-5" }, "caretaker-A", true),
    false,
  );
  // B themselves must still see/be notified about it.
  assert.equal(
    isTaskVisibleToCaretaker({ assignedTo: "caretaker-B", sowId: "sow-5" }, "caretaker-B", true),
    true,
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
  assert.deepEqual(mine.notification.data, { sowNumber: "SW-001", days: 7, dueDate: "2026-01-08" });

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

test("evaluateMySowAttention — fires for high OR medium risk on a sow assigned to this caretaker, carrying riskLevel", () => {
  const high = { riskLevel: "high", sowId: "sow-1", sowNumber: "SW-001" };
  const mineHigh = evaluateMySowAttention(high, "assessment-1", SETTINGS, "caretaker-1", true);
  assert.ok(mineHigh);
  assert.equal(mineHigh.eventKey, "mySowAttention_caretaker-1_assessment-1");
  assert.equal(mineHigh.notification.type, "sowAttention");
  assert.equal(mineHigh.notification.data.riskLevel, "high");

  const medium = { riskLevel: "medium", sowId: "sow-1", sowNumber: "SW-001" };
  const mineMedium = evaluateMySowAttention(medium, "assessment-1", SETTINGS, "caretaker-1", true);
  assert.ok(mineMedium, "medium risk must notify the assigned caretaker, same as the Owner");
  assert.equal(mineMedium.notification.data.riskLevel, "medium");

  const notMine = evaluateMySowAttention(high, "assessment-1", SETTINGS, "caretaker-1", false);
  assert.equal(notMine, null);

  const lowRisk = evaluateMySowAttention(
    { riskLevel: "low", sowId: "sow-1" }, "assessment-1", SETTINGS, "caretaker-1", true,
  );
  assert.equal(lowRisk, null);

  const normalRisk = evaluateMySowAttention(
    { riskLevel: "normal", sowId: "sow-1" }, "assessment-1", SETTINGS, "caretaker-1", true,
  );
  assert.equal(normalRisk, null);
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

// ── Idempotency / ON CONFLICT (requirement: no read-before-write) ────────

test("generateFarrowingReminders — clears a reminder made for another due date, then one idempotent INSERT ... ON CONFLICT (event_key) DO NOTHING", async () => {
  const calls = queuePool([
    { rows: [{ id: "b1", sow_id: "s1", sow_number: "SOW-01", expected_farrowing_date: "2026-01-05" }] },
    {},
    {},
  ]);

  await generateFarrowingReminders({ farmId: "farm-1", user: { uid: "owner-1" } }, SETTINGS, "2026-01-01");

  // The SELECT breedings; a DELETE of this key only if it was for another
  // date (her due date was corrected); then the single upsert — no
  // existence-check SELECT (PostgreSQL's UNIQUE constraint makes it
  // unnecessary).
  assert.equal(calls.length, 3);
  assert.match(calls[1].sql, /DELETE FROM notifications/);
  assert.deepEqual(calls[1].params, ["farrowingReminder_b1", "2026-01-05 "]);
  assert.match(calls[2].sql, /INSERT INTO notifications/);
  assert.match(calls[2].sql, /ON CONFLICT \(event_key\) DO NOTHING/);
  assert.equal(calls[2].params[0], "farrowingReminder_b1"); // event_key
  assert.equal(calls[2].params[1], "farrowingReminder"); // type
});

test("generateFarrowingReminders — produces no INSERT when nothing is eligible (e.g. preference disabled)", async () => {
  const calls = queuePool([
    { rows: [{ id: "b1", sow_id: "s1", sow_number: "SOW-01", expected_farrowing_date: "2026-01-05" }] },
  ]);

  await generateFarrowingReminders(
    { farmId: "farm-1", user: { uid: "owner-1" } },
    { ...SETTINGS, farrowingReminders: false },
    "2026-01-01"
  );

  assert.equal(calls.length, 1); // only the SELECT — no upsert attempted
});

// ── listNotifications (Owner) ────────────────────────────────────────────

test("listNotifications — generates due notifications then returns the farm's own list, newest first", async () => {
  const calls = queuePool([
    { rows: [{ notification_settings: {} }] }, // loadNotificationSettings
    { rows: [] }, // generateFarrowingReminders: breedings
    { rows: [] }, // generateTaskNotifications: tasks
    { rows: [] }, // generateSowAttentionAlerts: health_assessments
    { rows: [] }, // generateHeatCheckReminders: breedings waiting for their check
    { rows: [] }, // generateCareReminders: my own open plans
    {
      rows: [
        NOTIFICATION_ROW,
        { ...NOTIFICATION_ROW, id: "n2", read: true, created_at: new Date("2026-02-01T00:00:00.000Z") },
      ],
    },
  ]);
  const res = makeRes();

  await listNotifications({ farmId: "farm-1", user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.notifications.length, 2);
  assert.equal(res.body.unreadCount, 1);
  const listCall = calls[calls.length - 1];
  assert.match(listCall.sql, /WHERE n\.farm_id = \$1 AND n\.owner_id = \$2/);
  assert.deepEqual(listCall.params, ["farm-1", "owner-1"]);
});

test("listNotifications — 500 on a PostgreSQL error", async () => {
  queuePool([new Error("connection lost")]);
  const res = makeRes();

  await listNotifications({ farmId: "farm-1", user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 500);
});

// ── markNotificationRead / markAllNotificationsRead (Owner) ─────────────

test("markNotificationRead — 404 when not found / wrong farm", async () => {
  queuePool([{ rows: [{ ...NOTIFICATION_ROW, farm_id: "farm-2" }] }]);
  const res = makeRes();

  await markNotificationRead({ params: { id: "n1" }, farmId: "farm-1", user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 404);
});

test("markNotificationRead — 200 marks an unread notification read", async () => {
  const calls = queuePool([
    { rows: [NOTIFICATION_ROW] },
    { rows: [{ ...NOTIFICATION_ROW, read: true, read_at: new Date("2026-03-02T00:00:00.000Z") }] },
  ]);
  const res = makeRes();

  await markNotificationRead({ params: { id: "n1" }, farmId: "farm-1", user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.notification.read, true);
  assert.match(calls[1].sql, /UPDATE notifications SET read = true, read_at = now\(\)/);
});

test("markNotificationRead — already-read notification is a no-op (no UPDATE issued)", async () => {
  const calls = queuePool([{ rows: [{ ...NOTIFICATION_ROW, read: true }] }]);
  const res = makeRes();

  await markNotificationRead({ params: { id: "n1" }, farmId: "farm-1", user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.length, 1); // only the SELECT
});

test("markAllNotificationsRead — one atomic UPDATE scoped to farm + owner, returns the row count", async () => {
  const calls = queuePool([{ rowCount: 4 }]);
  const res = makeRes();

  await markAllNotificationsRead({ farmId: "farm-1", user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.updated, 4);
  assert.match(calls[0].sql, /UPDATE notifications SET read = true, read_at = now\(\) WHERE farm_id = \$1 AND owner_id = \$2 AND read = false/);
  assert.deepEqual(calls[0].params, ["farm-1", "owner-1"]);
});

test("markAllNotificationsRead — 500 on a PostgreSQL error", async () => {
  queuePool([new Error("connection lost")]);
  const res = makeRes();

  await markAllNotificationsRead({ farmId: "farm-1", user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 500);
});

// ── getMyNotifications / markMyNotificationRead / markAllMyNotificationsRead (Caretaker) ──

test("getMyNotifications — 404 when the caller has no caretaker relationship at all AND no direct-uid notification", async () => {
  queuePool([
    // findMyCaretakerDocs: linked only — no email on this profile, so its
    // own by-email query short-circuits without touching the pool at all.
    { rows: [] },
    { rows: [] }, // findMyActiveCaretaker — not active, no generation runs
    { rows: [] }, // final notifications SELECT (caretaker_id OR recipient_uid) — nothing matches either
  ]);
  const res = makeRes();

  await getMyNotifications({ user: { uid: "caretaker-uid" }, userProfile: {} }, res);

  assert.equal(res.statusCode, 404);
});

test("getMyNotifications — 200 for a REMOVED caretaker with zero relationships, via their direct-uid removedFromFarm notification", async () => {
  const calls = queuePool([
    // findMyCaretakerDocs: linked only — no email on this profile.
    { rows: [] },
    { rows: [] }, // findMyActiveCaretaker — gone, no generation runs
    {
      rows: [
        { ...NOTIFICATION_ROW, id: "n9", type: "removedFromFarm", owner_id: null, caretaker_id: null, recipient_uid: "caretaker-uid" },
      ],
    },
  ]);
  const res = makeRes();

  await getMyNotifications({ user: { uid: "caretaker-uid" }, userProfile: {} }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.notifications[0].type, "removedFromFarm");
  const listCall = calls[calls.length - 1];
  assert.match(listCall.sql, /caretaker_id = ANY\(\$1::text\[\]\) OR recipient_uid = \$2/);
  assert.deepEqual(listCall.params, [[], "caretaker-uid"]);
});

test("getMyNotifications — a pending-only Caretaker still gets 200 with just their invitation notification(s)", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", status: "pending", caretaker_uid: "caretaker-uid", email: "maria@farm.com" }] }, // linked
    { rows: [] }, // by-email
    { rows: [] }, // findMyActiveCaretaker — not active, so no generation runs
    { rows: [{ ...NOTIFICATION_ROW, id: "n3", type: "farmInvitation", owner_id: null, caretaker_id: "c1" }] },
  ]);
  const res = makeRes();

  await getMyNotifications({ user: { uid: "caretaker-uid" }, userProfile: { email: "maria@farm.com" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.notifications[0].type, "farmInvitation");
  const listCall = calls[calls.length - 1];
  assert.match(listCall.sql, /caretaker_id = ANY\(\$1::text\[\]\) OR recipient_uid = \$2/);
  assert.deepEqual(listCall.params, [["c1"], "caretaker-uid"]);
});

test("getMyNotifications — an active Caretaker triggers generation before returning the list", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", status: "active", caretaker_uid: "caretaker-uid", email: "maria@farm.com" }] }, // linked
    { rows: [] }, // by-email (already linked, still queried)
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] }, // findMyActiveCaretaker
    { rows: [{ notification_settings: {} }] }, // loadNotificationSettings
    { rows: [] }, // assigned sows
    { rows: [] }, // generateMyFarrowingReminders: breedings
    { rows: [] }, // generateMyTaskNotifications: tasks
    { rows: [] }, // generateMySowAttentionAlerts: health_assessments
    // generateMyHeatCheckReminders: none any more — a caretaker's heat
    // checks come as tasks the Owner gave them.
    { rows: [] }, // generateMyCareReminders: the pen cleaning / pen move of sows they farrow
    { rows: [NOTIFICATION_ROW] },
  ]);
  const res = makeRes();

  await getMyNotifications({ user: { uid: "caretaker-uid" }, userProfile: { email: "maria@farm.com" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.length, 10);
  assert.match(calls[8].sql, /farrowing_caretaker_id = \$2/);
});

test("markMyNotificationRead — 404 when the notification doesn't belong to any of the caller's relationships", async () => {
  queuePool([
    { rows: [{ id: "c1", status: "active", caretaker_uid: "caretaker-uid", email: "maria@farm.com" }] },
    { rows: [] },
    { rows: [{ ...NOTIFICATION_ROW, caretaker_id: "someone-elses-relationship" }] },
  ]);
  const res = makeRes();

  await markMyNotificationRead({ params: { id: "n1" }, user: { uid: "caretaker-uid" }, userProfile: { email: "maria@farm.com" } }, res);

  assert.equal(res.statusCode, 404);
});

test("markMyNotificationRead — 404 when the notification's recipient_uid belongs to a DIFFERENT account", async () => {
  queuePool([
    { rows: [] }, // findMyCaretakerDocs: linked — none (no email on this profile either)
    { rows: [{ ...NOTIFICATION_ROW, caretaker_id: null, recipient_uid: "someone-elses-uid" }] },
  ]);
  const res = makeRes();

  await markMyNotificationRead({ params: { id: "n1" }, user: { uid: "caretaker-uid" }, userProfile: {} }, res);

  assert.equal(res.statusCode, 404);
});

test("markMyNotificationRead — 200 for a REMOVED caretaker marking their own direct-uid removedFromFarm notification read", async () => {
  const calls = queuePool([
    { rows: [] }, // findMyCaretakerDocs: linked — the caretakers row is gone (no email on this profile either)
    { rows: [{ ...NOTIFICATION_ROW, type: "removedFromFarm", caretaker_id: null, recipient_uid: "caretaker-uid" }] },
    { rows: [{ ...NOTIFICATION_ROW, type: "removedFromFarm", caretaker_id: null, recipient_uid: "caretaker-uid", read: true }] },
  ]);
  const res = makeRes();

  await markMyNotificationRead({ params: { id: "n1" }, user: { uid: "caretaker-uid" }, userProfile: {} }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.notification.read, true);
  assert.equal(calls.length, 3);
});

test("markMyNotificationRead — 200 marks the caller's own notification read", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", status: "active", caretaker_uid: "caretaker-uid", email: "maria@farm.com" }] },
    { rows: [] },
    { rows: [{ ...NOTIFICATION_ROW, caretaker_id: "c1", owner_id: null }] },
    { rows: [{ ...NOTIFICATION_ROW, caretaker_id: "c1", owner_id: null, read: true }] },
  ]);
  const res = makeRes();

  await markMyNotificationRead({ params: { id: "n1" }, user: { uid: "caretaker-uid" }, userProfile: { email: "maria@farm.com" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.notification.read, true);
  assert.equal(calls.length, 4);
});

test("markAllMyNotificationsRead — 200 with updated: 0 when the caller has no relationship and no direct-uid notifications", async () => {
  // No email on this profile, so findMyCaretakerDocs's by-email query never
  // touches the pool — only its "linked" query, then the UPDATE.
  const calls = queuePool([{ rows: [] }, { rowCount: 0 }]);
  const res = makeRes();

  await markAllMyNotificationsRead({ user: { uid: "caretaker-uid" }, userProfile: {} }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.updated, 0);
  assert.deepEqual(calls[1].params, [[], "caretaker-uid"]);
});

test("markAllMyNotificationsRead — one atomic UPDATE scoped to the caller's relationship ids OR their own uid", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", status: "active", caretaker_uid: "caretaker-uid", email: "maria@farm.com" }] },
    { rows: [] },
    { rowCount: 2 },
  ]);
  const res = makeRes();

  await markAllMyNotificationsRead({ user: { uid: "caretaker-uid" }, userProfile: { email: "maria@farm.com" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.updated, 2);
  assert.match(calls[2].sql, /caretaker_id = ANY\(\$1::text\[\]\) OR recipient_uid = \$2/);
  assert.deepEqual(calls[2].params, [["c1"], "caretaker-uid"]);
});

// ── Heat check reminders (guided pregnancy check) ────────────────────────

const { evaluateHeatCheckReminder } = require("../src/controllers/notificationController");
const WAITING = { id: "b1", sow_id: "s1", sow_number: "BELLA", breeding_date: "2026-10-01", checks: [] };

const ON = { heatCheckReminders: true };
const MORNING = 7;

test("evaluateHeatCheckReminder — Day 18 with no check: heatCheckDue once per attempt; caretaker copy keyed apart", () => {
  const r = evaluateHeatCheckReminder(WAITING, ON, "2026-10-19", "", MORNING);
  assert.equal(r.notification.type, "heatCheckDue");
  assert.equal(r.eventKey, "heatCheckDue:b1:2026-10-01");
  assert.deepEqual(r.notification.data, { sowNumber: "BELLA", from: "2026-10-19", to: "2026-10-25", round: 1 });
  assert.equal(evaluateHeatCheckReminder(WAITING, ON, "2026-10-19", ":ct:c1", MORNING).eventKey, "heatCheckDue:b1:2026-10-01:ct:c1");
});

test("evaluateHeatCheckReminder — none once checked, before Day 18, before 6 AM, or with the setting off; Day 38 → secondHeatCheckDue", () => {
  const checked = { ...WAITING, checks: [{ checkDate: "2026-10-20", result: "no-heat" }] };
  assert.equal(evaluateHeatCheckReminder(checked, ON, "2026-10-22", "", MORNING), null);
  assert.equal(evaluateHeatCheckReminder(WAITING, ON, "2026-10-10", "", MORNING), null);
  assert.equal(evaluateHeatCheckReminder(WAITING, ON, "2026-10-19", "", 5), null);
  // The Owner's own time (Settings): 8 AM → nothing at 7, sent at 8.
  assert.equal(evaluateHeatCheckReminder(WAITING, { ...ON, heatCheckReminderHour: 8 }, "2026-10-19", "", 7), null);
  assert.ok(evaluateHeatCheckReminder(WAITING, { ...ON, heatCheckReminderHour: 8 }, "2026-10-19", "", 8));
  assert.equal(evaluateHeatCheckReminder(WAITING, { heatCheckReminders: false }, "2026-10-19", "", MORNING), null);
  // Its own setting — no longer tied to farrowing reminders.
  assert.ok(evaluateHeatCheckReminder(WAITING, { farrowingReminders: false }, "2026-10-19", "", MORNING));
  assert.equal(evaluateHeatCheckReminder(checked, ON, "2026-11-08", "", MORNING).notification.type, "secondHeatCheckDue");
  const heat = { ...WAITING, checks: [{ checkDate: "2026-10-20", result: "heat" }] };
  assert.equal(evaluateHeatCheckReminder(heat, ON, "2026-11-08", "", MORNING), null);
});

test("evaluateHeatCheckReminder — the window's last day, still not checked: heatCheckLastDay (round 1 / 2)", () => {
  const first = evaluateHeatCheckReminder(WAITING, ON, "2026-10-25", "", MORNING);
  assert.equal(first.notification.type, "heatCheckLastDay");
  assert.equal(first.eventKey, "heatCheckLastDay:1:b1:2026-10-01");
  assert.equal(first.notification.data.round, 1);
  const checked = { ...WAITING, checks: [{ checkDate: "2026-10-20", result: "no-heat" }] };
  const second = evaluateHeatCheckReminder(checked, ON, "2026-11-15", "", MORNING);
  assert.equal(second.notification.type, "heatCheckLastDay");
  assert.equal(second.notification.data.round, 2);
});

test("generateMyHeatCheckReminders — a caretaker with an open Heat Check task for the sow gets the task's reminder instead", async () => {
  const { generateMyHeatCheckReminders } = require("../src/controllers/notificationController");
  const calls = queuePool([{}]);
  const row = { ...WAITING, breeding_date: addDaysIso(-19), heat_task_assignees: ["c1"] };
  await generateMyHeatCheckReminders({ id: "c1", farmId: "farm-1" }, ON, todayIso(), new Set(["s1"]), [row]);
  assert.equal(calls.length, 0);
});

function todayIso() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
function addDaysIso(n) {
  return new Date(Date.parse(todayIso() + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
}

// ── One reminder per job, to the person doing it ─────────────────────────

test("ownerHeatCheckReminder — You, unless you give it to a caretaker: a task → none; otherwise all (caretaker or not)", () => {
  const { ownerHeatCheckReminder } = require("../src/controllers/notificationController");
  const base = { ...WAITING, checks: [] };
  // Day 18 (window start).
  assert.equal(ownerHeatCheckReminder({ ...base, has_heat_task: true }, ON, "2026-10-19", MORNING), null);
  assert.equal(ownerHeatCheckReminder({ ...base, sow_caretaker: "c1" }, ON, "2026-10-19", MORNING).notification.type, "heatCheckDue");
  assert.equal(ownerHeatCheckReminder({ ...base, sow_caretaker: null }, ON, "2026-10-19", MORNING).notification.type, "heatCheckDue");
  // Day 24 (last day, still not checked): the Owner hears even when a caretaker has the sow.
  assert.equal(
    ownerHeatCheckReminder({ ...base, sow_caretaker: "c1" }, ON, "2026-10-25", MORNING).notification.type,
    "heatCheckLastDay"
  );
});

test("generateMyHeatCheckReminders — the Owner took the sow's task: the caretaker isn't reminded either", async () => {
  const { generateMyHeatCheckReminders } = require("../src/controllers/notificationController");
  const calls = queuePool([{}]);
  const row = { ...WAITING, breeding_date: addDaysIso(-19), heat_task_assignees: [], has_heat_task: true };
  await generateMyHeatCheckReminders({ id: "c1", farmId: "farm-1" }, ON, todayIso(), new Set(["s1"]), [row]);
  assert.equal(calls.length, 0);
});

test("generateTaskNotifications — a caretaker's task: the Owner gets no 'due soon', only 'overdue'", async () => {
  const { generateTaskNotifications } = require("../src/controllers/notificationController");
  // Due right now (Philippine time): "due soon", not yet overdue (that's an
  // hour after its time).
  const nowManila = new Date(Date.now() + 8 * 3600 * 1000).toISOString();
  const soon = {
    id: "t1",
    sow_id: null,
    title: "Feed",
    due_date: nowManila.slice(0, 10),
    due_time: nowManila.slice(11, 16),
    assigned_to: "c1",
  };
  let calls = queuePool([{ rows: [soon] }, {}]);
  await generateTaskNotifications({ farmId: "farm-1", user: { uid: "owner-1" } }, { taskReminders: true, taskReminderMinutes: 15 }, todayIso());
  assert.equal(calls.filter((c) => /INSERT INTO notifications/.test(c.sql)).length, 0);

  const late = { ...soon, due_date: addDaysIso(-2) };
  calls = queuePool([{ rows: [late] }, {}]);
  await generateTaskNotifications({ farmId: "farm-1", user: { uid: "owner-1" } }, { taskReminders: true, taskReminderMinutes: 15 }, todayIso());
  const insert = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(insert.params[1], "taskOverdue");

  const own = { ...soon, assigned_to: null };
  calls = queuePool([{ rows: [own] }, {}]);
  await generateTaskNotifications({ farmId: "farm-1", user: { uid: "owner-1" } }, { taskReminders: true, taskReminderMinutes: 15 }, todayIso());
  assert.equal(calls.find((c) => /INSERT INTO notifications/.test(c.sql)).params[1], "taskReminder");
});

test("the bell hides unread task reminders once the task is done, gone or no longer theirs", async () => {
  const calls = queuePool([
    { rows: [{ notification_settings: {} }] },
    { rows: [] },
    { rows: [] },
    { rows: [] },
    { rows: [] },
    { rows: [] },
  ]);
  await listNotifications({ farmId: "farm-1", user: { uid: "owner-1" } }, makeRes());
  const sql = calls[calls.length - 1].sql;
  assert.match(sql, /LEFT JOIN tasks t ON t\.id = n\.task_id/);
  assert.match(sql, /t\.id IS NULL OR t\.completed/);
  assert.match(sql, /n\.type = 'taskReminder' AND t\.assigned_to IS NOT NULL/);
});

// ── The Owner's own care plans (2026-10-14) ────────────────────────────────
const { evaluateCareReminder } = require("../src/controllers/notificationController");

const CARE_PLAN = {
  id: "v1",
  sowId: "s1",
  breedingId: "b1",
  name: "Mycoplasma Vaccine",
  category: "vaccine",
  sowNumber: "Archive Test",
  scheduledDate: "2026-10-14",
  completed: false,
  hasTask: false,
};
const CARE_SETTINGS = { taskReminders: true, heatCheckReminderHour: 6 };

test("evaluateCareReminder — 'Due today' from the reminder hour, with the plan in data", () => {
  assert.equal(evaluateCareReminder(CARE_PLAN, CARE_SETTINGS, "2026-10-14", 5), null);
  const due = evaluateCareReminder(CARE_PLAN, CARE_SETTINGS, "2026-10-14", 6);
  assert.equal(due.eventKey, "careDue_v1");
  assert.equal(due.notification.type, "careDue");
  assert.deepEqual(due.notification.data, {
    planId: "v1",
    name: "Mycoplasma Vaccine",
    category: "vaccine",
    sowNumber: "Archive Test",
    dueDate: "2026-10-14",
  });
});

test("evaluateCareReminder — 'Overdue' once its day has passed (any hour); nothing before its day", () => {
  const late = evaluateCareReminder(CARE_PLAN, CARE_SETTINGS, "2026-10-16", 0);
  assert.equal(late.eventKey, "careOverdue_v1");
  assert.equal(late.notification.type, "careOverdue");
  assert.equal(evaluateCareReminder(CARE_PLAN, CARE_SETTINGS, "2026-10-13", 12), null);
});

test("evaluateCareReminder — none when done, given to a caretaker, or task reminders are off", () => {
  assert.equal(evaluateCareReminder({ ...CARE_PLAN, completed: true }, CARE_SETTINGS, "2026-10-14", 9), null);
  assert.equal(evaluateCareReminder({ ...CARE_PLAN, hasTask: true }, CARE_SETTINGS, "2026-10-14", 9), null);
  assert.equal(evaluateCareReminder(CARE_PLAN, { ...CARE_SETTINGS, taskReminders: false }, "2026-10-14", 9), null);
});

test("generateMyHeatCheckReminders — a caretaker isn't reminded about a heat check nobody gave them", async () => {
  const { generateMyHeatCheckReminders } = require("../src/controllers/notificationController");
  const calls = queuePool([{}]);
  const row = { ...WAITING, breeding_date: addDaysIso(-18), heat_task_assignees: [], has_heat_task: false };
  await generateMyHeatCheckReminders({ id: "c1", farmId: "farm-1" }, ON, todayIso(), new Set(["s1"]), [row]);
  assert.equal(calls.length, 0);
});

test("evaluatePregnancyDecisionDue — once, after her 2nd heat check window (Day 46+), from the reminder hour", () => {
  const { evaluatePregnancyDecisionDue } = require("../src/controllers/notificationController");
  const row = { id: "b1", sow_id: "s1", sow_number: "SEP 22", breeding_date: "2026-09-01" };
  // Day 45 (still in the window): nothing.
  assert.equal(evaluatePregnancyDecisionDue(row, ON, "2026-10-16", 9), null);
  // Day 46, before the hour: nothing; from the hour: the nudge.
  assert.equal(evaluatePregnancyDecisionDue(row, ON, "2026-10-17", 3), null);
  const due = evaluatePregnancyDecisionDue(row, ON, "2026-10-17", 9);
  assert.equal(due.eventKey, "pregnancyDecisionDue:b1:2026-09-01");
  assert.equal(due.notification.type, "pregnancyDecisionDue");
  assert.deepEqual(due.notification.data, { sowNumber: "SEP 22", day: 46 });
  // Heat check reminders off: nothing.
  assert.equal(evaluatePregnancyDecisionDue(row, { ...ON, heatCheckReminders: false }, "2026-10-17", 9), null);
});

test("serializeNotification — 'settled' (already dealt with) comes from the list query", () => {
  const { serializeNotification } = require("../src/controllers/notificationController");
  const base = { id: "n1", type: "pregnancyDecisionDue", data: {}, read: false, created_at: new Date() };
  assert.equal(serializeNotification({ ...base, settled: true }).settled, true);
  assert.equal(serializeNotification(base).settled, false);
});

test("SETTLED_SQL — covers each decision / reminder that can be dealt with", () => {
  const { SETTLED_SQL } = require("../src/controllers/notificationController");
  for (const type of [
    "taskReminder", "pregnancyDecisionDue", "farrowingReminder", "farrowingHandedOver",
    "heatCheckLastDay", "caretakerLeaveRequested", "farmInvitation", "sowAttention",
  ]) {
    assert.ok(SETTLED_SQL.includes(`'${type}'`), type);
  }
  // Archived / gone sow.
  assert.ok(SETTLED_SQL.includes("s.archived"));
});

test("SUPERSEDED_SQL — one row per thing: a newer reminder about the same thing hides the older", () => {
  const { SUPERSEDED_SQL } = require("../src/controllers/notificationController");
  for (const type of ["taskOverdue", "careOverdue", "farrowingReminder", "farrowingHandedOver", "pregnancyDecisionDue", "heatCheckLastDay"]) {
    assert.ok(SUPERSEDED_SQL.includes(`'${type}'`), type);
  }
  // Same person only, and only newer ones.
  assert.ok(SUPERSEDED_SQL.includes("n2.created_at > n.created_at"));
  // A risky assessment is ONE 'Sow attention' row, not also 'assessment done'.
  assert.ok(SUPERSEDED_SQL.includes("'healthAssessmentCreated'"));
});

test("evaluateSowAttention — says who checked her; never alerts you about your own check", () => {
  const a = { riskLevel: "high", sowId: "s1", sowNumber: "OCT 12", submittedBy: "ct-uid", submittedByName: "Kurtaker" };
  const forOwner = evaluateSowAttention(a, "a1", SETTINGS, "owner-uid");
  assert.equal(forOwner.notification.data.checkedBy, "Kurtaker");
  assert.equal(evaluateSowAttention(a, "a1", SETTINGS, "ct-uid"), null);
  const { evaluateMySowAttention } = require("../src/controllers/notificationController");
  assert.equal(evaluateMySowAttention(a, "a1", SETTINGS, "c1", true, "ct-uid"), null);
  assert.ok(evaluateMySowAttention({ ...a, submittedBy: "owner-uid" }, "a1", SETTINGS, "c1", true, "ct-uid"));
});

// ── Timing (2026-10-23): overdue an hour after a timed task's time; an
// untimed task reminds at the person's morning time. ─────────────────────

test("a timed task is overdue an hour after its time — not the next day", () => {
  const task = { completed: false, dueDate: "2026-01-02", dueTime: "08:00", title: "Feed sows", sowId: null };
  const due = Date.parse("2026-01-02T08:00:00+08:00");
  const settings = { ...SETTINGS, taskReminderMinutes: 0 };

  // At its time: "due" (the reminder), not overdue yet.
  assert.equal(evaluateTaskNotification(task, "t1", settings, "2026-01-02", due).notification.type, "taskReminder");
  assert.equal(evaluateTaskNotification(task, "t1", settings, "2026-01-02", due + 59 * 60_000).notification.type, "taskReminder");
  // An hour after: overdue, the same day.
  assert.equal(evaluateTaskNotification(task, "t1", settings, "2026-01-02", due + 60 * 60_000).notification.type, "taskOverdue");

  // A caretaker's copy follows the same rule.
  assert.equal(evaluateMyTaskOverdue(task, "t1", settings, "2026-01-02", "c1", true, due + 59 * 60_000), null);
  assert.ok(evaluateMyTaskOverdue(task, "t1", settings, "2026-01-02", "c1", true, due + 60 * 60_000));
});

test("an untimed task is still overdue only once its day has passed", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "Clean pen", sowId: null };
  const lateEvening = Date.parse("2026-01-02T21:00:00+08:00");
  assert.equal(evaluateTaskNotification(task, "t1", SETTINGS, "2026-01-02", lateEvening).notification.type, "taskReminder");
  assert.equal(evaluateMyTaskOverdue(task, "t1", SETTINGS, "2026-01-02", "c1", true, lateEvening), null);
  assert.equal(evaluateTaskNotification(task, "t1", SETTINGS, "2026-01-03").notification.type, "taskOverdue");
});

test("an untimed task reminds at the person's morning time (not 9:00)", () => {
  const task = { completed: false, dueDate: "2026-01-02", title: "Clean pen", sowId: null };
  const settings = { ...SETTINGS, taskReminderMinutes: 0, heatCheckReminderHour: 6 };
  const six = Date.parse("2026-01-02T06:00:00+08:00");
  assert.equal(evaluateTaskNotification(task, "t1", settings, "2026-01-02", six - 60_000), null);
  assert.ok(evaluateTaskNotification(task, "t1", settings, "2026-01-02", six));
  assert.equal(evaluateMyTaskReminder(task, "t1", settings, "2026-01-02", "c1", true, six - 60_000), null);
  assert.ok(evaluateMyTaskReminder(task, "t1", settings, "2026-01-02", "c1", true, six));
});

test("a rescheduled task reminds again: the old reminder for another date is cleared before saving", async () => {
  const { generateTaskNotifications } = require("../src/controllers/notificationController");
  const calls = queuePool([
    { rows: [{ id: "t9", sow_id: null, title: "Feed", due_date: "2025-01-05", due_time: "07:30", assigned_to: null }] },
    {},
    {},
  ]);
  await generateTaskNotifications({ farmId: "farm-1", user: { uid: "owner-1" } }, { taskReminders: true, taskReminderMinutes: 15 }, "2026-01-01");
  assert.match(calls[1].sql, /DELETE FROM notifications/);
  assert.deepEqual(calls[1].params, ["taskOverdue_t9", "2025-01-05 07:30"]);
  assert.match(calls[2].sql, /INSERT INTO notifications/);
});
