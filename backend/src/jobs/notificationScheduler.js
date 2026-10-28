const { pool } = require("../config/postgres");
const {
  DEFAULT_NOTIFICATION_SETTINGS,
  normalizeTaskReminderMinutes,
  manilaTodayString,
  generateFarrowingReminders,
  generateTaskNotifications,
  generateSowAttentionAlerts,
  generateMyFarrowingReminders,
  generateMyTaskNotifications,
  generateMySowAttentionAlerts,
  generateHeatCheckReminders,
  generateMyHeatCheckReminders,
  generateCareReminders,
  generateMyCareReminders,
  loadWaitingBreedings,
} = require("../controllers/notificationController");
const { requestPushSend } = require("../utils/pushSender");

// Proactive scheduler. Runs the EXACT SAME generation functions the on-demand
// endpoints call — no separate/duplicate notification logic — just triggered
// by a timer instead of a request, for every Owner/Caretaker account instead
// of only the one making the request. Idempotency is untouched: both paths
// write through upsertNotification/upsertMyNotification, keyed by
// event_key — PostgreSQL's UNIQUE constraint (via INSERT ... ON CONFLICT DO
// NOTHING) makes whichever of (scheduler tick, on-demand poll) reaches an
// event first win, and the other a no-op, with no read step either side.
//
// No new infrastructure: this is a plain in-process setInterval inside the
// same long-running `node server.js` process.

// Light on the database (a free-tier cloud PostgreSQL bills compute time and
// only sleeps when nothing queries it): one pass every 15 minutes (override
// with NOTIFICATIONS_SCHEDULER_MINUTES), none at night, and an .env switch to
// turn it off while developing. Opening the notification bell still generates
// due notifications on demand, so nothing is lost — a scheduled reminder just
// arrives up to one interval later.
const DEFAULT_TICK_MINUTES = 15;
const tickMinutes = () => {
  const n = Number.parseInt(process.env.NOTIFICATIONS_SCHEDULER_MINUTES ?? "", 10);
  return Number.isInteger(n) && n >= 1 && n <= 120 ? n : DEFAULT_TICK_MINUTES;
};
const TICK_INTERVAL_MS = tickMinutes() * 60_000;
/** The first pass after the server starts — soon, not a whole interval. */
const STARTUP_DELAY_MS = 20_000;

// Quiet hours, Philippine time: 10 PM – 5 AM. No reminder is due then (heat
// check reminders start at 5 AM at the earliest), and the database can sleep.
const QUIET_FROM_HOUR = 22;
const QUIET_TO_HOUR = 5;
const manilaHourOf = (now) => new Date(now + 8 * 60 * 60 * 1000).getUTCHours();

/** Pure: whether a scheduled pass should run at `now` (ms). */
const isQuietHour = (now = Date.now()) => {
  const hour = manilaHourOf(now);
  return hour >= QUIET_FROM_HOUR || hour < QUIET_TO_HOUR;
};

/** NOTIFICATIONS_SCHEDULER=off (or false / 0) turns the scheduler off. */
const schedulerDisabled = () => /^(off|false|0|no)$/i.test(String(process.env.NOTIFICATIONS_SCHEDULER ?? "").trim());

const settingsFor = async (uid) => {
  const { rows } = await pool.query(`SELECT notification_settings FROM users WHERE uid = $1`, [uid]);
  const stored = rows[0]?.notification_settings || {};
  return {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...stored,
    taskReminderMinutes: normalizeTaskReminderMinutes(
      stored.taskReminderMinutes ?? DEFAULT_NOTIFICATION_SETTINGS.taskReminderMinutes
    ),
  };
};

// Every non-archived farm, one generation pass per owner — an Owner's
// X-Farm-Id header lets them operate on any farm they own, not just their
// currently-selected one, so this must not rely on users.farm_id (their
// last-selected farm only) and must iterate every farm directly.
const runOwnerGeneration = async (today, now) => {
  const { rows: farmRows } = await pool.query(`SELECT id, owner_id FROM farms WHERE status != 'archived'`);
  for (const farm of farmRows) {
    const ctx = { farmId: farm.id, user: { uid: farm.owner_id } };
    const settings = await settingsFor(farm.owner_id);

    await generateFarrowingReminders(ctx, settings, today);
    await generateTaskNotifications(ctx, settings, today, now);
    await generateSowAttentionAlerts(ctx, settings);
    await generateHeatCheckReminders(ctx, settings, today);
    await generateCareReminders(ctx, settings, today);
  }
};

// Every active, linked caretaker relationship — mirrors getMyNotifications'
// assignedSowIds resolution exactly. Grouped by farm so each farm's
// sows/breedings/tasks/health_assessments are queried ONCE per tick, not
// once per caretaker on that farm — a farm with N active caretakers costs
// the same 4 farm-scoped queries as a farm with 1. No generation/
// eligibility/idempotency logic is duplicated here; the completed/
// pregnancy_status/risk_level WHERE clauses below are the same safe,
// provably-equivalent read-volume filters notificationController.js's own
// generate* functions use.
const runCaretakerGeneration = async (today, now) => {
  const { rows: caretakerRows } = await pool.query(
    `SELECT id, farm_id, caretaker_uid FROM caretakers WHERE status = 'active' AND caretaker_uid IS NOT NULL`
  );

  const caretakersByFarm = new Map();
  for (const row of caretakerRows) {
    const caretaker = { id: row.id, farmId: row.farm_id, caretakerUid: row.caretaker_uid };
    const list = caretakersByFarm.get(row.farm_id) || [];
    list.push(caretaker);
    caretakersByFarm.set(row.farm_id, list);
  }

  for (const [farmId, caretakers] of caretakersByFarm) {
    // Every caretaker works on the whole farm (no sow assignment any more).
    const { rows: sowRows } = await pool.query(`SELECT id FROM sows WHERE farm_id = $1 AND NOT archived`, [farmId]);
    const farmSowIds = new Set(sowRows.map((r) => r.id));
    const { rows: breedingRows } = await pool.query(
      `SELECT id, sow_id, sow_number, expected_farrowing_date::text AS expected_farrowing_date, farrowing_caretaker_id
       FROM breedings WHERE farm_id = $1 AND NOT completed AND pregnancy_status = 'confirmed'`,
      [farmId]
    );
    const { rows: taskRows } = await pool.query(
      `SELECT id, sow_id, assigned_to, created_by, owner_id, title, due_date::text AS due_date, due_time, category, action,
       (SELECT v.category FROM vaccination_records v WHERE v.id = tasks.vaccination_record_id) AS care_category
       FROM tasks WHERE farm_id = $1 AND NOT completed`,
      [farmId]
    );
    const { rows: healthAssessmentRows } = await pool.query(
      `SELECT id, sow_id, breeding_id, sow_number, risk_level, submitted_by, submitted_by_name
       FROM health_assessments WHERE farm_id = $1 AND risk_level IN ('high', 'medium') AND undone_at IS NULL`,
      [farmId]
    );

    const waitingRows = await loadWaitingBreedings(farmId);

    for (const caretaker of caretakers) {
      const settings = await settingsFor(caretaker.caretakerUid);
      // "Their sows" = the farm's: a "Sow needs attention" alert reaches every
      // caretaker; farrowing and task reminders still follow who was given
      // the work (the farrower / the task's assignee).
      const assignedSowIds = farmSowIds;

      await generateMyFarrowingReminders(caretaker, settings, today, assignedSowIds, breedingRows);
      await generateMyTaskNotifications(caretaker, settings, today, assignedSowIds, now, taskRows);
      await generateMySowAttentionAlerts(caretaker, settings, assignedSowIds, healthAssessmentRows);
      await generateMyHeatCheckReminders(caretaker, settings, today, assignedSowIds, waitingRows);
      await generateMyCareReminders(caretaker, settings, today);
    }
  }
};

// No PostgreSQL transaction wraps these generation loops: each upsert is
// already a single, independently atomic INSERT ... ON CONFLICT statement,
// and the events within one tick are intentionally independent of each
// other — one event's insert failing must not roll back every other
// unrelated event already written this same tick (and every event's
// eligibility is re-evaluated fresh on the next tick regardless, so partial
// progress within a tick is safe, not harmful).
const runTick = async ({ force = false } = {}) => {
  const today = manilaTodayString();
  const now = Date.now();
  if (!force && isQuietHour(now)) return;
  try {
    await runOwnerGeneration(today, now);
    await runCaretakerGeneration(today, now);
    // Pop-ups for the reminders this pass just made.
    requestPushSend(0);
  } catch (error) {
    // Best-effort — one failed tick (e.g. a transient PostgreSQL connection
    // error) must never crash the server; the next tick a minute later
    // retries from scratch, and idempotency (event_key's UNIQUE constraint)
    // means nothing is lost or duplicated either way. No quota-style cooldown
    // here: PostgreSQL/Neon has no equivalent of Firestore's daily
    // RESOURCE_EXHAUSTED free-tier exhaustion, so none is invented.
    // The database refusing every query (e.g. Neon's plan quota, code 53000)
    // is one line, not a full stack trace every interval.
    if (error && error.code === "53000") {
      console.error(`notificationScheduler: database quota exceeded — skipped (${error.message})`);
      return;
    }
    console.error("notificationScheduler tick failed:", error);
  }
};

// Called once from server.js at boot. Returns the interval handle so it can
// be cleared (used by tests — never called in normal operation). Guarded
// against being started twice in the same process.
let schedulerHandle = null;
const startNotificationScheduler = () => {
  if (schedulerHandle) return schedulerHandle;
  if (schedulerDisabled()) {
    console.log("notificationScheduler: off (NOTIFICATIONS_SCHEDULER=off) — notifications update when the bell is opened.");
    return null;
  }
  schedulerHandle = setInterval(() => runTick(), TICK_INTERVAL_MS);
  // One pass right after start (a deploy, or waking from sleep) — not a
  // full interval later. Outside quiet hours only, like every pass.
  setTimeout(() => runTick(), STARTUP_DELAY_MS).unref?.();
  console.log(
    `notificationScheduler: every ${TICK_INTERVAL_MS / 60_000} min, quiet ${QUIET_FROM_HOUR}:00–${QUIET_TO_HOUR}:00 (Philippine time).`
  );
  return schedulerHandle;
};

module.exports = {
  startNotificationScheduler,
  runTick,
  // Exported for unit tests only (backend/test/notificationScheduler.test.js).
  runOwnerGeneration,
  runCaretakerGeneration,
  isQuietHour,
  schedulerDisabled,
  TICK_INTERVAL_MS,
};
