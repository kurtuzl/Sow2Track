// notificationScheduler (PostgreSQL) tests. Same stubbing approach as
// notificationController.test.js: pool.query is a response queue consumed in
// call order (shared with the generate* functions it calls, since both
// modules use the same pool singleton). No real database connection or timer
// is created — this job is pure PostgreSQL now (settingsFor read Firestore
// while userController.js was unmigrated; it now reads
// users.notification_settings). startNotificationScheduler's interval is
// cleared immediately after the one test that exercises it.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  runTick,
  runOwnerGeneration,
  runCaretakerGeneration,
  startNotificationScheduler,
  isQuietHour,
  schedulerDisabled,
  TICK_INTERVAL_MS,
} = require("../src/jobs/notificationScheduler");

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

// ── runOwnerGeneration ───────────────────────────────────────────────────

test("runOwnerGeneration — queries only non-archived farms", async () => {
  const calls = queuePool([{ rows: [] }]);
  await runOwnerGeneration("2026-01-01", Date.now());
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /FROM farms WHERE status != 'archived'/);
});

test("runOwnerGeneration — runs all three generators per farm using that farm's own Owner settings", async () => {
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ notification_settings: {} }] }, // settingsFor(owner-1)
    { rows: [] }, // generateFarrowingReminders: breedings
    { rows: [] }, // generateTaskNotifications: tasks
    { rows: [] }, // generateSowAttentionAlerts: health_assessments
    { rows: [] }, // generateHeatCheckReminders: breedings waiting for their check
    { rows: [] }, // generateCareReminders: my own open plans
  ]);

  await runOwnerGeneration("2026-01-01", Date.now());

  assert.equal(calls.length, 7);
  assert.match(calls[2].sql, /FROM breedings/);
  assert.match(calls[3].sql, /FROM tasks/);
  assert.match(calls[4].sql, /FROM health_assessments/);
  assert.match(calls[5].sql, /pregnancy_checks/);
  assert.match(calls[6].sql, /FROM vaccination_records/);
});

test("runOwnerGeneration — an eligible farrowing reminder is upserted idempotently (farrowing reminders)", async () => {
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ notification_settings: {} }] }, // settingsFor(owner-1)
    { rows: [{ id: "b1", sow_id: "s1", sow_number: "SOW-01", expected_farrowing_date: "2026-01-05" }] },
    {}, // clear a reminder made for another date (none)
    {}, // upsert INSERT (generateFarrowingReminders finishes its own loop before the next generator runs)
    { rows: [] }, // generateTaskNotifications: tasks
    { rows: [] }, // generateSowAttentionAlerts: health_assessments
    { rows: [] }, // generateHeatCheckReminders
    { rows: [] }, // generateCareReminders: my own open plans
  ]);

  await runOwnerGeneration("2026-01-01", Date.now());

  const insertCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(insertCall, "expected a notification INSERT");
  assert.match(insertCall.sql, /ON CONFLICT \(event_key\) DO NOTHING/);
  assert.equal(insertCall.params[1], "farrowingReminder"); // type
});

test("runOwnerGeneration — an overdue task produces a taskOverdue upsert (overdue tasks)", async () => {
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ notification_settings: {} }] }, // settingsFor(owner-1)
    { rows: [] }, // generateFarrowingReminders: breedings (none eligible)
    { rows: [{ id: "t1", sow_id: null, title: "Feed sows", due_date: "2025-01-01", due_time: "09:00" }] },
    {}, // clear a reminder made for another date (none)
    {}, // upsert INSERT
    { rows: [] }, // generateSowAttentionAlerts: health_assessments
    { rows: [] }, // generateHeatCheckReminders
    { rows: [] }, // generateCareReminders: my own open plans
  ]);

  await runOwnerGeneration("2026-01-01", Date.now());

  const insertCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(insertCall);
  assert.equal(insertCall.params[1], "taskOverdue");
});

test("runOwnerGeneration — a high/medium-risk health assessment produces a sowAttention upsert (sow attention)", async () => {
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ notification_settings: {} }] }, // settingsFor(owner-1)
    { rows: [] },
    { rows: [] },
    { rows: [{ id: "a1", sow_id: "s1", breeding_id: "b1", sow_number: "SOW-01", risk_level: "high" }] },
    {}, // upsert INSERT
    { rows: [] }, // generateHeatCheckReminders
    { rows: [] }, // generateCareReminders: my own open plans
  ]);

  await runOwnerGeneration("2026-01-01", Date.now());

  const insertCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(insertCall);
  assert.equal(insertCall.params[1], "sowAttention");
});

test("runOwnerGeneration — disabled taskReminders preference silences both reminder and overdue (notification settings)", async () => {
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ notification_settings: { taskReminders: false } }] }, // settingsFor(owner-1)
    { rows: [] },
    { rows: [{ id: "t1", sow_id: null, title: "Feed sows", due_date: "2025-01-01", due_time: "09:00" }] },
    { rows: [] },
    { rows: [] }, // generateHeatCheckReminders
    { rows: [] }, // generateCareReminders: my own open plans
  ]);

  await runOwnerGeneration("2026-01-01", Date.now());

  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

// ── runCaretakerGeneration (caretaker activity) ─────────────────────────

test("runCaretakerGeneration — queries only active caretakers with a linked uid", async () => {
  const calls = queuePool([{ rows: [] }]);
  await runCaretakerGeneration("2026-01-01", Date.now());
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /WHERE status = 'active' AND caretaker_uid IS NOT NULL/);
});

test("runCaretakerGeneration — fetches each farm's domain data ONCE, shared across every caretaker on it", async () => {
  const calls = queuePool([
    {
      rows: [
        { id: "c1", farm_id: "farm-1", caretaker_uid: "caretaker-uid-1" },
        { id: "c2", farm_id: "farm-1", caretaker_uid: "caretaker-uid-2" },
      ],
    }, // SELECT caretakers
    { rows: [] }, // SELECT sows for farm-1 (shared)
    { rows: [] }, // SELECT breedings for farm-1 (shared)
    { rows: [] }, // SELECT tasks for farm-1 (shared)
    { rows: [] }, // SELECT health_assessments for farm-1 (shared)
    { rows: [] }, // SELECT breedings waiting for their check (shared)
    { rows: [{ notification_settings: {} }] }, // settingsFor(caretaker-uid-1)
    { rows: [] }, // their pen cleaning / pen move (sows they farrow)
    { rows: [{ notification_settings: {} }] }, // settingsFor(caretaker-uid-2)
    { rows: [] }, // their pen cleaning / pen move
  ]);

  await runCaretakerGeneration("2026-01-01", Date.now());

  // 1 caretaker query + 5 shared per-farm queries (incl. heat checks) + per
  // caretaker (2, here) their settings and their pen cleaning / pen move =
  // 10 total — the 5 shared farm-level queries are still the actual fix for
  // the old "N times the reads for N caretakers" read-volume problem.
  assert.equal(calls.length, 10);
});

test("runCaretakerGeneration — a sow assigned to one caretaker produces no event for a different caretaker on the same farm", async () => {
  const calls = queuePool([
    {
      rows: [
        { id: "c1", farm_id: "farm-1", caretaker_uid: "caretaker-uid-1" },
        { id: "c2", farm_id: "farm-1", caretaker_uid: "caretaker-uid-2" },
      ],
    },
    { rows: [{ id: "s1", assigned_to: "c1" }] }, // sows — only assigned to c1
    // Farrowing handed over to c1 (their reminder).
    { rows: [{ id: "b1", sow_id: "s1", sow_number: "SOW-01", expected_farrowing_date: "2026-01-05", farrowing_caretaker_id: "c1" }] },
    { rows: [] }, // tasks (all 4 farm-level queries run before the per-caretaker loop)
    { rows: [] }, // health_assessments
    { rows: [] }, // breedings waiting for their check
    { rows: [{ notification_settings: {} }] }, // settingsFor(c1)
    {}, // clear a reminder made for another date (none)
    {}, // upsert — fires only for c1 (sow assigned to them), inside the caretaker loop
    { rows: [] }, // c1's pen cleaning / pen move
    { rows: [{ notification_settings: {} }] }, // settingsFor(c2)
    { rows: [] }, // c2's pen cleaning / pen move
  ]);

  await runCaretakerGeneration("2026-01-01", Date.now());

  const insertCalls = calls.filter((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(insertCalls.length, 1);
  assert.equal(insertCalls[0].params[3], "c1"); // caretaker_id column
});

// ── runTick (scheduler error handling) ──────────────────────────────────

test("runTick — a failed generation pass is caught and logged, never throws (no quota-style cooldown — see this migration's report)", async () => {
  queuePool([new Error("connection refused")]);
  await assert.doesNotReject(() => runTick({ force: true }));
});

test("runTick — runs owner generation then caretaker generation in order", async () => {
  const calls = queuePool([
    { rows: [] }, // runOwnerGeneration: farms
    { rows: [] }, // runCaretakerGeneration: caretakers
  ]);
  await runTick({ force: true });
  assert.equal(calls.length, 2);
  assert.match(calls[0].sql, /FROM farms/);
  assert.match(calls[1].sql, /FROM caretakers/);
});

// ── startNotificationScheduler (startup behavior) ───────────────────────

test("startNotificationScheduler — guarded against being started twice in the same process", () => {
  const first = startNotificationScheduler();
  const second = startNotificationScheduler();
  assert.equal(first, second);
  clearInterval(first);
});

// ── Light on the database ───────────────────────────────────────────────

const atManila = (hour) => Date.UTC(2026, 9, 13, hour - 8 < 0 ? hour + 16 : hour - 8, 30) - (hour - 8 < 0 ? 86400000 : 0);

test("quiet hours: 10 PM – 5 AM Philippine time", () => {
  assert.equal(isQuietHour(atManila(23)), true);
  assert.equal(isQuietHour(atManila(2)), true);
  assert.equal(isQuietHour(atManila(4)), true);
  assert.equal(isQuietHour(atManila(5)), false);
  assert.equal(isQuietHour(atManila(12)), false);
  assert.equal(isQuietHour(atManila(21)), false);
});

test("runs every 15 minutes by default", () => {
  assert.equal(TICK_INTERVAL_MS, 15 * 60_000);
});

test("NOTIFICATIONS_SCHEDULER=off turns it off", () => {
  const before = process.env.NOTIFICATIONS_SCHEDULER;
  process.env.NOTIFICATIONS_SCHEDULER = "off";
  assert.equal(schedulerDisabled(), true);
  process.env.NOTIFICATIONS_SCHEDULER = "on";
  assert.equal(schedulerDisabled(), false);
  if (before === undefined) delete process.env.NOTIFICATIONS_SCHEDULER;
  else process.env.NOTIFICATIONS_SCHEDULER = before;
});

test("runTick — a quota error is logged as one line and never throws", async () => {
  const err = Object.assign(new Error("Your account or project has exceeded the quota."), { code: "53000" });
  queuePool([err]);
  const logs = [];
  const original = console.error;
  console.error = (...args) => logs.push(args.join(" "));
  try {
    await assert.doesNotReject(() => runTick({ force: true }));
  } finally {
    console.error = original;
  }
  assert.equal(logs.length, 1);
  assert.match(logs[0], /database quota exceeded/);
});
