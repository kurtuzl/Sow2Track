// notificationScheduler (PostgreSQL) tests. Same stubbing approach as
// notificationController.test.js: pool.query is a response queue consumed in
// call order (shared with the generate* functions it calls, since both
// modules use the same pool singleton). db.collection(...) is stubbed for
// the one remaining Firestore touch point (notificationSettings —
// userController.js is not migrated). No real database connection or timer
// is created — startNotificationScheduler's interval is cleared immediately
// after the one test that exercises it.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { db } = require("../src/config/firebase");
const {
  runTick,
  runOwnerGeneration,
  runCaretakerGeneration,
  startNotificationScheduler,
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

function mockFirestoreUsers(settingsByUid = {}) {
  db.collection = (name) => {
    if (name === "users") {
      return {
        doc: (uid) => ({
          get: async () => ({
            exists: Boolean(settingsByUid[uid]),
            data: () => ({ notificationSettings: settingsByUid[uid] || {} }),
          }),
        }),
      };
    }
    throw new Error(`Unexpected Firestore collection access in test: ${name}`);
  };
}

// ── runOwnerGeneration ───────────────────────────────────────────────────

test("runOwnerGeneration — queries only non-archived farms", async () => {
  const calls = queuePool([{ rows: [] }]);
  await runOwnerGeneration("2026-01-01", Date.now());
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /FROM farms WHERE status != 'archived'/);
});

test("runOwnerGeneration — runs all three generators per farm using that farm's own Owner settings", async () => {
  mockFirestoreUsers({ "owner-1": {} });
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] }, // generateFarrowingReminders: breedings
    { rows: [] }, // generateTaskNotifications: tasks
    { rows: [] }, // generateSowAttentionAlerts: health_assessments
  ]);

  await runOwnerGeneration("2026-01-01", Date.now());

  assert.equal(calls.length, 4);
  assert.match(calls[1].sql, /FROM breedings/);
  assert.match(calls[2].sql, /FROM tasks/);
  assert.match(calls[3].sql, /FROM health_assessments/);
});

test("runOwnerGeneration — an eligible farrowing reminder is upserted idempotently (farrowing reminders)", async () => {
  mockFirestoreUsers({ "owner-1": {} });
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ id: "b1", sow_id: "s1", sow_number: "SOW-01", expected_farrowing_date: "2026-01-05" }] },
    {}, // upsert INSERT (generateFarrowingReminders finishes its own loop before the next generator runs)
    { rows: [] }, // generateTaskNotifications: tasks
    { rows: [] }, // generateSowAttentionAlerts: health_assessments
  ]);

  await runOwnerGeneration("2026-01-01", Date.now());

  const insertCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(insertCall, "expected a notification INSERT");
  assert.match(insertCall.sql, /ON CONFLICT \(event_key\) DO NOTHING/);
  assert.equal(insertCall.params[1], "farrowingReminder"); // type
});

test("runOwnerGeneration — an overdue task produces a taskOverdue upsert (overdue tasks)", async () => {
  mockFirestoreUsers({ "owner-1": {} });
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] }, // generateFarrowingReminders: breedings (none eligible)
    { rows: [{ id: "t1", sow_id: null, title: "Feed sows", due_date: "2025-01-01", due_time: "09:00" }] },
    {}, // upsert INSERT
    { rows: [] }, // generateSowAttentionAlerts: health_assessments
  ]);

  await runOwnerGeneration("2026-01-01", Date.now());

  const insertCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(insertCall);
  assert.equal(insertCall.params[1], "taskOverdue");
});

test("runOwnerGeneration — a high/medium-risk health assessment produces a sowAttention upsert (sow attention)", async () => {
  mockFirestoreUsers({ "owner-1": {} });
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [] },
    { rows: [{ id: "a1", sow_id: "s1", breeding_id: "b1", sow_number: "SOW-01", risk_level: "high" }] },
    {}, // upsert INSERT
  ]);

  await runOwnerGeneration("2026-01-01", Date.now());

  const insertCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(insertCall);
  assert.equal(insertCall.params[1], "sowAttention");
});

test("runOwnerGeneration — disabled taskReminders preference silences both reminder and overdue (notification settings)", async () => {
  mockFirestoreUsers({ "owner-1": { taskReminders: false } });
  const calls = queuePool([
    { rows: [{ id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [{ id: "t1", sow_id: null, title: "Feed sows", due_date: "2025-01-01", due_time: "09:00" }] },
    { rows: [] },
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
  mockFirestoreUsers({ "caretaker-uid-1": {}, "caretaker-uid-2": {} });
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
  ]);

  await runCaretakerGeneration("2026-01-01", Date.now());

  // 1 caretaker query + 4 shared per-farm queries = 5 total, regardless of
  // how many caretakers (2, here) are on that farm — the actual fix for the
  // old "N times the reads for N caretakers" read-volume problem.
  assert.equal(calls.length, 5);
});

test("runCaretakerGeneration — a sow assigned to one caretaker produces no event for a different caretaker on the same farm", async () => {
  mockFirestoreUsers({ "caretaker-uid-1": {}, "caretaker-uid-2": {} });
  const calls = queuePool([
    {
      rows: [
        { id: "c1", farm_id: "farm-1", caretaker_uid: "caretaker-uid-1" },
        { id: "c2", farm_id: "farm-1", caretaker_uid: "caretaker-uid-2" },
      ],
    },
    { rows: [{ id: "s1", assigned_to: "c1" }] }, // sows — only assigned to c1
    { rows: [{ id: "b1", sow_id: "s1", sow_number: "SOW-01", expected_farrowing_date: "2026-01-05" }] },
    { rows: [] }, // tasks (all 4 farm-level queries run before the per-caretaker loop)
    { rows: [] }, // health_assessments
    {}, // upsert — fires only for c1 (sow assigned to them), inside the caretaker loop
  ]);

  await runCaretakerGeneration("2026-01-01", Date.now());

  const insertCalls = calls.filter((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(insertCalls.length, 1);
  assert.equal(insertCalls[0].params[3], "c1"); // caretaker_id column
});

// ── runTick (scheduler error handling) ──────────────────────────────────

test("runTick — a failed generation pass is caught and logged, never throws (no quota-style cooldown — see this migration's report)", async () => {
  queuePool([new Error("connection refused")]);
  await assert.doesNotReject(() => runTick());
});

test("runTick — runs owner generation then caretaker generation in order", async () => {
  const calls = queuePool([
    { rows: [] }, // runOwnerGeneration: farms
    { rows: [] }, // runCaretakerGeneration: caretakers
  ]);
  await runTick();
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
