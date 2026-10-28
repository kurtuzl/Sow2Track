const { pool } = require("../config/postgres");
const {
  findMyActiveCaretaker,
  isTaskVisibleToCaretaker: sharedIsTaskVisibleToCaretaker,
} = require("../utils/caretakerAccess");
const { heatCheckReminderOf, windowsOf, REMINDER_FROM_HOUR, SECOND_WINDOW, manilaHour } = require("../utils/pregnancyCheck");
const { PEN_PREP_SQL } = require("../utils/vaccinationRules");

// Mirrors userController.js's DEFAULT_NOTIFICATION_SETTINGS exactly, kept as
// a local copy (not imported) so this file never needs to modify
// userController.js's exports.
const DEFAULT_NOTIFICATION_SETTINGS = {
  farrowingReminders: true,
  taskReminders: true,
  sowAttentionAlerts: true,
  caretakerActivity: true,
  // Heat check reminders (guided pregnancy check) — its own switch.
  heatCheckReminders: true,
  // The hour (Philippine time, 0–23) heat check reminders go out.
  heatCheckReminderHour: 6,
  farrowingPrepDays: 7,
  taskReminderDays: 1,
  taskReminderMinutes: 15,
};

// "1 day before" (1440) is no longer a valid option, so any account with
// that value already stored reads back as the new default (15) instead, with
// no data migration.
const normalizeTaskReminderMinutes = (minutes) => (minutes === 1440 ? 15 : minutes);

// This user's notificationSettings, defaults-merged and normalized — shared
// by listNotifications/getMyNotifications (Owner and Caretaker self-service
// respectively), the only two places this file needs another account's
// stored preferences.
const loadNotificationSettings = async (uid) => {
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

// A row belongs to the request's active farm.
const inFarm = (row, req) =>
  row && row.farm_id === req.farmId && row.owner_id === req.user.uid;

const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

// Philippine-time (UTC+8) calendar day.
const manilaTodayString = () => {
  const shifted = new Date(Date.now() + 8 * 3_600_000);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth();
  const d = shifted.getUTCDate();
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

// Whole days from one YYYY-MM-DD date to another (positive = the second date
// is in the future). Returns null for an unparseable date.
const daysBetween = (fromDateStr, toDateStr) => {
  const from = Date.parse(`${fromDateStr}T00:00:00Z`);
  const to = Date.parse(`${toDateStr}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return null;
  return Math.round((to - from) / 86_400_000);
};

// The exact instant `offsetMinutes` before a task's own scheduled dueDate +
// dueTime, anchored to Philippine time (+08:00). Returns null for an
// unparseable date/time.
const reminderTriggerInstant = (dueDate, dueTime, offsetMinutes) => {
  const taskInstant = Date.parse(`${dueDate}T${dueTime}:00+08:00`);
  if (Number.isNaN(taskInstant)) return null;
  return taskInstant - offsetMinutes * 60_000;
};

/** A task with no time reminds at the person's morning time (their heat
 *  check / care hour) — "09:00" only when that isn't known. */
const untimedTaskTime = (settings) =>
  Number.isInteger(settings?.heatCheckReminderHour)
    ? `${String(settings.heatCheckReminderHour).padStart(2, "0")}:00`
    : "09:00";

/** A timed task is overdue an hour after its time (room for an "at task
 *  time" reminder first); an untimed one once its day has passed. */
const OVERDUE_AFTER_MINUTES = 60;
const isTaskOverdue = (task, today, now) => {
  const daysUntil = daysBetween(today, task.dueDate);
  if (daysUntil === null) return false;
  if (daysUntil < 0) return true;
  if (!task.dueTime) return false;
  const due = reminderTriggerInstant(task.dueDate, task.dueTime, 0);
  return due !== null && now >= due + OVERDUE_AFTER_MINUTES * 60_000;
};

// ── Pure decision logic (exported for unit testing, unchanged from the
// Firestore version — these operate on plain camelCase objects the callers
// below construct from PostgreSQL rows, not on raw rows directly, so no
// storage-shape change was needed here). ──────────────────────────────────

/** Which farrowing reminder is due (2026-10-15): "soon" once her date is
 *  within farrowingPrepDays (the original one, key unchanged), "today" on
 *  the day, "late" once if the day passed and she hasn't farrowed. Null =
 *  none. data.days < 0 tells the apps she's late. */
const farrowingReminderKeySuffix = (daysUntil, prepDays) => {
  if (daysUntil === null) return null;
  if (daysUntil < 0) return "_late";
  if (daysUntil === 0) return "_today";
  return daysUntil <= prepDays ? "" : null;
};

/** Farrowing Reminders — per active, confirmed breeding cycle: once its
 *  expected farrowing date is within the configured farrowingPrepDays, on
 *  the day itself, and once more if she's past her date. */
const evaluateFarrowingReminder = (breeding, breedingId, settings, today) => {
  if (!settings.farrowingReminders) return null;
  if (breeding.completed) return null;
  if (breeding.pregnancyStatus !== "confirmed") return null;
  if (!breeding.expectedFarrowingDate) return null;

  const prepDays = Number(settings.farrowingPrepDays) || 7;
  const daysUntil = daysBetween(today, breeding.expectedFarrowingDate);
  const suffix = farrowingReminderKeySuffix(daysUntil, prepDays);
  if (suffix === null) return null;

  return {
    eventKey: `farrowingReminder_${breedingId}${suffix}`,
    notification: {
      type: "farrowingReminder",
      sowId: breeding.sowId ?? null,
      breedingId,
      taskId: null,
      healthAssessmentId: null,
      // dueDate: a corrected breeding date (her due date moves) reminds anew.
      data: { sowNumber: breeding.sowNumber || "", days: daysUntil, dueDate: breeding.expectedFarrowingDate },
    },
  };
};

/** What kind of task a reminder is about — so the bell shows its own
 *  title and icon (heat check, health check, vaccine…), not "Farm task". */
const taskKindData = (row) => ({
  taskCategory: row.category ?? null,
  taskAction: row.action ?? null,
  careCategory: row.care_category ?? null,
});
/** A notice made before it carried the task's kind: add it. */
const addTaskKind = (eventKey, kind) =>
  pool.query(
    `UPDATE notifications SET data = data || $2::jsonb WHERE event_key = $1 AND NOT (data ? 'taskCategory')`,
    [eventKey, JSON.stringify(kind)]
  );

/** Task Reminders / Task Overdue. */
const evaluateTaskNotification = (task, taskId, settings, today, now = Date.now()) => {
  if (!settings.taskReminders) return null;
  if (task.completed) return null;
  if (!task.dueDate) return null;

  const daysUntil = daysBetween(today, task.dueDate);
  if (daysUntil === null) return null;

  if (isTaskOverdue(task, today, now)) {
    return {
      eventKey: `taskOverdue_${taskId}`,
      notification: {
        type: "taskOverdue",
        sowId: task.sowId ?? null,
        breedingId: null,
        taskId,
        healthAssessmentId: null,
        data: { taskTitle: task.title || "", dueDate: task.dueDate, dueTime: task.dueTime || null },
      },
    };
  }

  const offsetMinutes = normalizeTaskReminderMinutes(Number(settings.taskReminderMinutes));
  const triggerAt = reminderTriggerInstant(
    task.dueDate,
    task.dueTime || untimedTaskTime(settings),
    Number.isFinite(offsetMinutes) ? offsetMinutes : 15
  );
  if (triggerAt === null || now < triggerAt) return null;

  return {
    eventKey: `taskReminder_${taskId}`,
    notification: {
      type: "taskReminder",
      sowId: task.sowId ?? null,
      breedingId: null,
      taskId,
      healthAssessmentId: null,
      data: { taskTitle: task.title || "", days: daysUntil, dueDate: task.dueDate, dueTime: task.dueTime || null },
    },
  };
};

/** Sow Attention Alerts — one per health assessment flagged "high" or
 *  "medium" risk. */
const evaluateSowAttention = (assessment, assessmentId, settings, myUid = null) => {
  if (!settings.sowAttentionAlerts) return null;
  if (assessment.riskLevel !== "high" && assessment.riskLevel !== "medium") return null;
  // Your own check: you already saw the result — no alert for yourself.
  if (myUid && assessment.submittedBy === myUid) return null;

  return {
    eventKey: `sowAttention_${assessmentId}`,
    notification: {
      type: "sowAttention",
      sowId: assessment.sowId ?? null,
      breedingId: assessment.breedingId ?? null,
      taskId: null,
      healthAssessmentId: assessmentId,
      // Who checked her, so the alert says it.
      data: { sowNumber: assessment.sowNumber || "", riskLevel: assessment.riskLevel, checkedBy: assessment.submittedByName || "" },
    },
  };
};

// ── PostgreSQL storage ───────────────────────────────────────────────────

const serializeNotification = (row) => ({
  id: row.id,
  type: row.type,
  sowId: row.sow_id ?? null,
  breedingId: row.breeding_id ?? null,
  taskId: row.task_id ?? null,
  healthAssessmentId: row.health_assessment_id ?? null,
  caretakerId: row.caretaker_id ?? null,
  data: row.data || {},
  read: Boolean(row.read),
  // Already dealt with: no label, not in "To do" (see SETTLED_SQL).
  settled: Boolean(row.settled),
  readAt: toISO(row.read_at),
  createdAt: toISO(row.created_at),
});

// Idempotent create for an Owner's own notification. Previously, Firestore's
// per-document-read billing made a read-before-write existence check (plus
// an in-memory knownEventKeys cache to avoid repeating it) necessary to keep
// generation cheap — that was the actual root cause of the earlier
// RESOURCE_EXHAUSTED quota incidents, not the generation queries themselves.
// PostgreSQL's UNIQUE constraint on notifications.event_key makes that whole
// workaround unnecessary: a single INSERT ... ON CONFLICT (event_key) DO
// NOTHING is already atomic and idempotent, with no read step and no cache to
// maintain, and it works correctly across multiple server processes/restarts
// (the in-memory cache did not). A one-shot notification with no event_key
// (e.g. taskAssigned, farrowingRecorded — written by other controllers) is
// simply never idempotency-checked, exactly as before.
/** A dated reminder (task, care plan, farrowing) already made for another
 *  date or time — the work was moved: drop it so the new date reminds
 *  anew (its key alone would block it). One without a date (made before
 *  dates were stored) is kept, so nothing reminds twice. */
const clearIfRescheduled = async (eventKey, data) => {
  if (!data || data.dueDate === undefined) return;
  await pool.query(
    `DELETE FROM notifications
     WHERE event_key = $1 AND data ? 'dueDate'
       AND (COALESCE(data->>'dueDate', '') || ' ' || COALESCE(data->>'dueTime', '')) <> $2`,
    [eventKey, `${data.dueDate ?? ""} ${data.dueTime ?? ""}`]
  );
};

const upsertNotification = async (req, eventKey, notification) => {
  await clearIfRescheduled(eventKey, notification.data);
  await pool.query(
    `INSERT INTO notifications (
       event_key, type, farm_id, owner_id, sow_id, breeding_id, task_id, health_assessment_id, data
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (event_key) DO NOTHING`,
    [
      eventKey,
      notification.type,
      req.farmId,
      req.user.uid,
      notification.sowId ?? null,
      notification.breedingId ?? null,
      notification.taskId ?? null,
      notification.healthAssessmentId ?? null,
      JSON.stringify(notification.data ?? {}),
    ]
  );
};

// Pure read-volume optimizations, not behavior changes: evaluateFarrowingReminder's
// first real checks are completed/pregnancyStatus, so a completed or
// non-confirmed breeding could never have produced a reminder anyway — these
// WHERE clauses just stop fetching rows that were always going to be
// discarded. Every breeding/task write path sets completed explicitly
// (schema default false), so this can't silently miss a row.
const generateFarrowingReminders = async (req, settings, today) => {
  const { rows } = await pool.query(
    // Handed over to a caretaker: they get the reminder, not the Owner.
    `SELECT id, sow_id, sow_number, expected_farrowing_date::text AS expected_farrowing_date
     FROM breedings WHERE farm_id = $1 AND owner_id = $2 AND NOT completed AND pregnancy_status = 'confirmed'
       AND farrowing_caretaker_id IS NULL`,
    [req.farmId, req.user.uid]
  );
  for (const row of rows) {
    const breeding = {
      sowId: row.sow_id,
      sowNumber: row.sow_number,
      expectedFarrowingDate: row.expected_farrowing_date,
      completed: false,
      pregnancyStatus: "confirmed",
    };
    const result = evaluateFarrowingReminder(breeding, row.id, settings, today);
    if (result) await upsertNotification(req, result.eventKey, result.notification);
  }
};

// ── Heat check reminders (Day 18 and Day 38) ─────────────────────────────
// Breedings waiting for their pregnancy check, with this attempt's checks.
const WAITING_BREEDINGS_SQL = `
  SELECT b.id, b.sow_id, b.sow_number, b.owner_id, b.breeding_date::text AS breeding_date,
    COALESCE(json_agg(json_build_object('checkDate', pc.check_date::text, 'result', pc.result, 'createdAt', pc.created_at))
      FILTER (WHERE pc.id IS NOT NULL), '[]') AS checks,
    -- Caretakers with an open Heat Check task for this sow (its own reminder
    -- replaces this one for them).
    ARRAY(SELECT t.assigned_to FROM tasks t
          WHERE t.sow_id = b.sow_id AND t.action = 'heat_check' AND NOT t.completed AND t.assigned_to IS NOT NULL)
      AS heat_task_assignees,
    -- Any open Heat Check task (its reminder replaces these, for everyone).
    EXISTS(SELECT 1 FROM tasks t WHERE t.sow_id = b.sow_id AND t.action = 'heat_check' AND NOT t.completed)
      AS has_heat_task,
    (SELECT s.assigned_to FROM sows s WHERE s.id = b.sow_id) AS sow_caretaker
  FROM breedings b
  LEFT JOIN pregnancy_checks pc ON pc.breeding_id = b.id AND pc.attempt_date = b.breeding_date
  WHERE b.farm_id = $1 AND NOT b.completed AND b.pregnancy_status = 'pending'
  GROUP BY b.id`;

// A "due soon" / "overdue" for a task that's done or gone — hidden (read or not).
const STALE_TASK_REMINDER = `(n.type IN ('taskReminder', 'taskOverdue')
                           AND (t.id IS NULL OR t.completed))`;

const loadWaitingBreedings = async (farmId) => (await pool.query(WAITING_BREEDINGS_SQL, [farmId])).rows;

/** Pure: the heat check reminder due today for this breeding, or null —
 *  its own "Heat check reminders" setting, from its time (default 6 AM,
 *  Philippine time).
 *  `suffix` keeps a caretaker's copy separate from the Owner's. */
const evaluateHeatCheckReminder = (row, settings, today, suffix = "", hour = manilaHour()) => {
  if (settings.heatCheckReminders === false) return null;
  const fromHour = Number.isInteger(settings.heatCheckReminderHour) ? settings.heatCheckReminderHour : REMINDER_FROM_HOUR;
  if (hour < fromHour) return null;
  const due = heatCheckReminderOf(row.id, row.breeding_date, row.checks, today);
  if (!due) return null;
  const windows = windowsOf(row.breeding_date);
  const window = due.round === 1 ? windows.first : windows.second;
  return {
    eventKey: due.eventKey + suffix,
    notification: {
      type: due.type,
      sowId: row.sow_id,
      breedingId: row.id,
      data: { sowNumber: row.sow_number || "", from: window.from, to: window.to, round: due.round },
    },
  };
};

/** Pure: the Owner's heat check reminder — "You, unless you give it to a
 *  caretaker": a sow with a Heat Check task gets none here (the task
 *  reminds whoever does it); every other waiting sow reminds the Owner —
 *  with or without a caretaker. */
const ownerHeatCheckReminder = (row, settings, today, hour) => {
  if (row.has_heat_task) return null;
  return evaluateHeatCheckReminder(row, settings, today, "", hour);
};

/** Pure: "Decide her pregnancy" — once, from the morning after her 2nd heat
 *  check window (Day 46+), while she's still waiting for the Owner's
 *  Confirm / Unsuccessful. Same "Heat check reminders" switch and hour. */
const evaluatePregnancyDecisionDue = (row, settings, today, hour = manilaHour()) => {
  if (settings.heatCheckReminders === false) return null;
  const fromHour = Number.isInteger(settings.heatCheckReminderHour) ? settings.heatCheckReminderHour : REMINDER_FROM_HOUR;
  if (hour < fromHour) return null;
  const day = daysBetween(row.breeding_date, today);
  if (day === null || day <= SECOND_WINDOW.to) return null;
  return {
    eventKey: `pregnancyDecisionDue:${row.id}:${row.breeding_date}`,
    notification: {
      type: "pregnancyDecisionDue",
      sowId: row.sow_id,
      breedingId: row.id,
      data: { sowNumber: row.sow_number || "", day },
    },
  };
};

const generateHeatCheckReminders = async (req, settings, today, rows) => {
  const list = rows ?? (await loadWaitingBreedings(req.farmId));
  for (const row of list) {
    if (row.owner_id && row.owner_id !== req.user.uid) continue;
    const result = ownerHeatCheckReminder(row, settings, today);
    if (result) await upsertNotification(req, result.eventKey, result.notification);
    const decide = evaluatePregnancyDecisionDue(row, settings, today);
    if (decide) await upsertNotification(req, decide.eventKey, decide.notification);
  }
};

const generateTaskNotifications = async (req, settings, today, now = Date.now()) => {
  const { rows } = await pool.query(
    `SELECT id, sow_id, title, due_date::text AS due_date, due_time, assigned_to, category, action,
       (SELECT v.category FROM vaccination_records v WHERE v.id = tasks.vaccination_record_id) AS care_category
     FROM tasks WHERE farm_id = $1 AND owner_id = $2 AND NOT completed`,
    [req.farmId, req.user.uid]
  );
  for (const row of rows) {
    const task = {
      sowId: row.sow_id,
      title: row.title,
      dueDate: row.due_date,
      dueTime: row.due_time,
      completed: false,
      assignedTo: row.assigned_to ?? null,
    };
    const result = evaluateTaskNotification(task, row.id, settings, today, now);
    // "Due soon" goes only to whoever does the task: a caretaker's task
    // reminds the caretaker, not the Owner (who still hears if it's overdue).
    if (result && task.assignedTo && result.notification.type === "taskReminder") continue;
    if (result) {
      const kind = taskKindData(row);
      Object.assign(result.notification.data, kind);
      await upsertNotification(req, result.eventKey, result.notification);
      await addTaskKind(result.eventKey, kind);
    }
  }
};

const generateSowAttentionAlerts = async (req, settings) => {
  const { rows } = await pool.query(
    `SELECT id, sow_id, breeding_id, sow_number, risk_level, submitted_by, submitted_by_name
     FROM health_assessments WHERE farm_id = $1 AND owner_id = $2 AND risk_level IN ('high', 'medium') AND undone_at IS NULL`,
    [req.farmId, req.user.uid]
  );
  for (const row of rows) {
    const assessment = {
      sowId: row.sow_id,
      breedingId: row.breeding_id,
      sowNumber: row.sow_number,
      riskLevel: row.risk_level,
      submittedBy: row.submitted_by,
      submittedByName: row.submitted_by_name,
    };
    const result = evaluateSowAttention(assessment, row.id, settings, req.user.uid);
    if (result) await upsertNotification(req, result.eventKey, result.notification);
  }
};

// ── The Owner's own care plans (2026-10-14) ──────────────────────────────
// A planned vaccine / medication / practice the Owner kept — not given to a
// caretaker as a task (a task reminds whoever has it). "Due today" from the
// morning (the farm's reminder hour) on its day; "Overdue" once its day has
// passed. Same "Task reminders" switch as tasks. Only plans of her current
// cycle: still pregnant, or farrowed within lactation (37 days) — and never
// a before-farrowing plan she didn't reach (farrowed early).
const CARE_LACTATION_DAYS = 37;

/** Pure: the reminder now due for this plan, or null. */
const evaluateCareReminder = (plan, settings, today, hour = manilaHour()) => {
  if (!settings.taskReminders) return null;
  if (plan.completed || plan.hasTask || !plan.scheduledDate) return null;
  const daysUntil = daysBetween(today, plan.scheduledDate);
  if (daysUntil === null || daysUntil > 0) return null;
  if (daysUntil === 0) {
    const fromHour = Number.isInteger(settings.heatCheckReminderHour) ? settings.heatCheckReminderHour : REMINDER_FROM_HOUR;
    if (hour < fromHour) return null;
  }
  const type = daysUntil === 0 ? "careDue" : "careOverdue";
  return {
    eventKey: `${type}_${plan.id}`,
    notification: {
      type,
      sowId: plan.sowId ?? null,
      breedingId: plan.breedingId ?? null,
      taskId: null,
      healthAssessmentId: null,
      data: {
        planId: plan.id,
        name: plan.name || "",
        category: plan.category || "",
        sowNumber: plan.sowNumber || "",
        dueDate: plan.scheduledDate,
      },
    },
  };
};

// The Owner's own open plans of a current cycle (see above).
const OWNER_CARE_PLANS_SQL = `
  SELECT v.id, v.sow_id, v.breeding_id, v.name, v.category, v.type,
    v.scheduled_date::text AS scheduled_date, s.tag_id AS sow_number
  FROM vaccination_records v
  -- Archived (died / sold): her piglets' care goes on while they're on the farm.
  JOIN sows s ON s.id = v.sow_id AND (NOT s.archived OR v.type = 'piglet')
  JOIN breedings b ON b.id = v.breeding_id
  WHERE v.farm_id = $1 AND v.owner_id = $2 AND NOT v.completed AND v.not_needed_reason IS NULL
    AND v.scheduled_date IS NOT NULL
    AND v.scheduled_date <= $3::date
    AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.vaccination_record_id = v.id)
    -- Her pen cleaning / pen move when a caretaker farrows her: theirs.
    AND NOT (b.farrowing_caretaker_id IS NOT NULL AND ${PEN_PREP_SQL("v")})
    AND (
      (NOT b.completed AND b.pregnancy_status = 'confirmed' AND v.type = 'sow')
      OR (b.completed AND b.farrowing_date IS NOT NULL
          AND b.farrowing_date >= ($3::date - ${CARE_LACTATION_DAYS})
          -- Her litter's care (hers and the piglets') stays open until done,
          -- even once weaned — up to Day 37.
          AND NOT (v.type = 'sow' AND v.scheduled_date < b.farrowing_date)
          -- Bred again: not Flushing (she's bred).
          AND (NOT EXISTS (SELECT 1 FROM breedings b2 WHERE b2.sow_id = v.sow_id AND NOT b2.completed)
               OR v.timing_key IS DISTINCT FROM '35d-af'))
    )`;

const generateCareReminders = async (req, settings, today, hour = manilaHour()) => {
  if (!settings.taskReminders) return;
  const { rows } = await pool.query(OWNER_CARE_PLANS_SQL, [req.farmId, req.user.uid, today]);
  for (const row of rows) {
    const plan = {
      id: row.id,
      sowId: row.sow_id,
      breedingId: row.breeding_id,
      name: row.name,
      category: row.category,
      sowNumber: row.sow_number,
      scheduledDate: row.scheduled_date,
      completed: false,
      hasTask: false,
    };
    const result = evaluateCareReminder(plan, settings, today, hour);
    if (result) await upsertNotification(req, result.eventKey, result.notification);
  }
};

// An unread care reminder whose plan is done, gone, or now a caretaker's
// task — hidden (same as a done task's reminder).
const STALE_CARE_REMINDER = `(n.type IN ('careDue', 'careOverdue')
  AND NOT EXISTS (SELECT 1 FROM vaccination_records v
                  JOIN breedings b ON b.id = v.breeding_id
                  WHERE v.id = n.data->>'planId' AND NOT v.completed AND v.not_needed_reason IS NULL
                    AND NOT EXISTS (SELECT 1 FROM tasks t2 WHERE t2.vaccination_record_id = v.id)
                    AND NOT (b.farrowing_caretaker_id IS NOT NULL AND ${PEN_PREP_SQL("v")})
                    -- Flushing once she's bred again: not needed.
                    AND NOT (v.type = 'sow' AND v.timing_key = '35d-af'
                             AND EXISTS (SELECT 1 FROM breedings b3 WHERE b3.sow_id = v.sow_id
                                           AND b3.id <> b.id AND b3.breeding_date >= b.farrowing_date))))`;

// ── A caretaker's pen cleaning / pen move ────────────────────────────────
// Done by whoever farrows her: when the Owner handed her farrowing to a
// caretaker, they get its "due today" / "overdue" reminder (not the Owner).
const MY_PEN_PREP_SQL = `
  SELECT v.id, v.sow_id, v.breeding_id, v.name, v.category,
    v.scheduled_date::text AS scheduled_date, s.tag_id AS sow_number
  FROM vaccination_records v
  JOIN sows s ON s.id = v.sow_id AND NOT s.archived
  JOIN breedings b ON b.id = v.breeding_id
  WHERE v.farm_id = $1 AND NOT v.completed AND v.not_needed_reason IS NULL
    AND v.scheduled_date IS NOT NULL AND v.scheduled_date <= $3::date
    AND NOT b.completed AND b.pregnancy_status = 'confirmed' AND b.farrowing_caretaker_id = $2
    AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.vaccination_record_id = v.id)
    AND ${PEN_PREP_SQL("v")}`;

const generateMyCareReminders = async (caretaker, settings, today, hour = manilaHour()) => {
  if (!settings.taskReminders) return;
  const { rows } = await pool.query(MY_PEN_PREP_SQL, [caretaker.farmId, caretaker.id, today]);
  for (const row of rows) {
    const result = evaluateCareReminder(
      {
        id: row.id,
        sowId: row.sow_id,
        breedingId: row.breeding_id,
        name: row.name,
        category: row.category,
        sowNumber: row.sow_number,
        scheduledDate: row.scheduled_date,
        completed: false,
        hasTask: false,
      },
      settings,
      today,
      hour
    );
    if (result) {
      await upsertMyNotification(caretaker.id, caretaker.farmId, `my_${caretaker.id}_${result.eventKey}`, result.notification);
    }
  }
};

// A caretaker's care reminder whose plan is done, gone, or no longer theirs.
const STALE_MY_CARE_REMINDER = `(n.type IN ('careDue', 'careOverdue')
  AND NOT EXISTS (SELECT 1 FROM vaccination_records v
                  JOIN breedings b ON b.id = v.breeding_id
                  WHERE v.id = n.data->>'planId' AND NOT v.completed AND v.not_needed_reason IS NULL
                    AND b.farrowing_caretaker_id = n.caretaker_id
                    AND NOT EXISTS (SELECT 1 FROM tasks t2 WHERE t2.vaccination_record_id = v.id)))`;

// A notification that's already dealt with (display only — nothing deleted):
// her sow is archived or gone; a newer reminder for the same task exists;
// the decision was made (pregnancy, leave request, farrowing hand-over,
// farm invitation); she farrowed or lost the pregnancy; the heat check
// was recorded; or a newer assessment says she's fine.
const SETTLED_SQL = `(CASE
  -- (Not her piglets' care still to do: they're still on the farm.)
  WHEN n.sow_id IS NOT NULL AND (s.id IS NULL OR (s.archived AND NOT (
    n.type IN ('careDue', 'careOverdue') AND EXISTS (
      SELECT 1 FROM vaccination_records pv WHERE pv.id = n.data->>'planId' AND pv.type = 'piglet'
        AND NOT pv.completed AND pv.not_needed_reason IS NULL)))) THEN true
  WHEN n.type IN ('taskReminder', 'taskOverdue') THEN EXISTS (
    SELECT 1 FROM notifications n2
    WHERE n2.task_id = n.task_id AND n2.type IN ('taskReminder', 'taskOverdue')
      AND n2.created_at > n.created_at
      AND n2.owner_id IS NOT DISTINCT FROM n.owner_id
      AND n2.caretaker_id IS NOT DISTINCT FROM n.caretaker_id)
  WHEN n.type = 'pregnancyDecisionDue' THEN NOT EXISTS (
    SELECT 1 FROM breedings b WHERE b.id = n.breeding_id AND NOT b.completed AND b.pregnancy_status = 'pending')
  WHEN n.type = 'farrowingReminder' THEN NOT EXISTS (
    SELECT 1 FROM breedings b WHERE b.id = n.breeding_id AND NOT b.completed AND b.pregnancy_status = 'confirmed')
  WHEN n.type = 'farrowingHandedOver' THEN NOT EXISTS (
    SELECT 1 FROM breedings b WHERE b.id = n.breeding_id AND NOT b.completed
      AND b.pregnancy_status <> 'unsuccessful' AND b.farrowing_caretaker_id = n.caretaker_id)
  WHEN n.type IN ('heatCheckDue', 'secondHeatCheckDue', 'heatCheckLastDay') THEN (
    NOT EXISTS (SELECT 1 FROM breedings b WHERE b.id = n.breeding_id AND NOT b.completed AND b.pregnancy_status = 'pending')
    OR EXISTS (SELECT 1 FROM pregnancy_checks pc WHERE pc.breeding_id = n.breeding_id
      AND n.data ? 'from' AND n.data ? 'to'
      AND pc.check_date BETWEEN (n.data->>'from')::date AND (n.data->>'to')::date))
  WHEN n.type = 'caretakerLeaveRequested' THEN NOT EXISTS (
    SELECT 1 FROM caretakers c WHERE c.id = n.data->>'caretakerId'
      AND c.leave_request_status = 'pending' AND c.leave_request_at <= n.created_at)
  WHEN n.type = 'farmInvitation' THEN NOT EXISTS (
    SELECT 1 FROM caretakers c WHERE c.id = n.caretaker_id AND c.status = 'pending')
  WHEN n.type = 'sowAttention' THEN NOT EXISTS (
    SELECT 1 FROM health_assessments h WHERE h.id = n.health_assessment_id)
    OR EXISTS (SELECT 1 FROM notifications n2 WHERE n2.type = 'sowAttention'
      AND n2.sow_id = n.sow_id AND n2.created_at > n.created_at
      AND n2.owner_id IS NOT DISTINCT FROM n.owner_id AND n2.caretaker_id IS NOT DISTINCT FROM n.caretaker_id)
    OR EXISTS (SELECT 1 FROM health_assessments h JOIN health_assessments a
      ON a.sow_id = h.sow_id AND a.created_at > h.created_at AND a.risk_level = 'low'
      WHERE h.id = n.health_assessment_id)
  ELSE false
END)`;

// One row per thing: an older reminder about the SAME thing (task, care
// plan, farrowing, heat check, hand-over, pregnancy decision) is hidden once
// a newer one exists — "Due soon" → "Due today" → "Overdue" reads as one
// row that changes, never a pile. Display only: nothing is deleted.
const SAME_PERSON = `n2.owner_id IS NOT DISTINCT FROM n.owner_id AND n2.caretaker_id IS NOT DISTINCT FROM n.caretaker_id
      AND n2.created_at > n.created_at`;
const SUPERSEDED_SQL = `(
  (n.type IN ('taskReminder', 'taskOverdue') AND n.task_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM notifications n2 WHERE n2.task_id = n.task_id
      AND n2.type IN ('taskReminder', 'taskOverdue') AND ${SAME_PERSON}))
  OR (n.type IN ('careDue', 'careOverdue') AND n.data ? 'planId' AND EXISTS (
    SELECT 1 FROM notifications n2 WHERE n2.type IN ('careDue', 'careOverdue')
      AND n2.data->>'planId' = n.data->>'planId' AND ${SAME_PERSON}))
  OR (n.type IN ('farrowingReminder', 'farrowingHandedOver', 'pregnancyDecisionDue') AND n.breeding_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM notifications n2 WHERE n2.type = n.type
      AND n2.breeding_id = n.breeding_id AND ${SAME_PERSON}))
  OR (n.type IN ('healthAssessmentCreated', 'healthAssessmentCreatedByOwner') AND n.health_assessment_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM notifications n2 WHERE n2.type = 'sowAttention'
      AND n2.health_assessment_id = n.health_assessment_id
      AND n2.owner_id IS NOT DISTINCT FROM n.owner_id AND n2.caretaker_id IS NOT DISTINCT FROM n.caretaker_id))
  -- An alert about your OWN health check (from before that stopped): you saw the result.
  OR (n.type = 'sowAttention' AND EXISTS (
    SELECT 1 FROM health_assessments h WHERE h.id = n.health_assessment_id
      AND (h.submitted_by = n.owner_id
           OR h.submitted_by = (SELECT c.caretaker_uid FROM caretakers c WHERE c.id = n.caretaker_id))))
  OR (n.type IN ('heatCheckDue', 'secondHeatCheckDue', 'heatCheckLastDay') AND n.breeding_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM notifications n2 WHERE n2.type IN ('heatCheckDue', 'secondHeatCheckDue', 'heatCheckLastDay')
      AND n2.breeding_id = n.breeding_id AND ${SAME_PERSON}))
)`;

// GET /api/notifications — generates any notifications now due for the
// caller's own farm (lazy/on-demand), then returns every notification for
// that farm/owner, newest first.
const listNotifications = async (req, res) => {
  try {
    const settings = await loadNotificationSettings(req.user.uid);

    const today = manilaTodayString();
    await generateFarrowingReminders(req, settings, today);
    await generateTaskNotifications(req, settings, today);
    await generateSowAttentionAlerts(req, settings);
    await generateHeatCheckReminders(req, settings, today);
    await generateCareReminders(req, settings, today);

    const { rows } = await pool.query(
      `SELECT n.*, ${SETTLED_SQL} AS settled
       FROM notifications n LEFT JOIN tasks t ON t.id = n.task_id LEFT JOIN sows s ON s.id = n.sow_id
       WHERE n.farm_id = $1 AND n.owner_id = $2
         AND NOT (${STALE_TASK_REMINDER}
                  OR ${STALE_CARE_REMINDER}
                  OR ${SUPERSEDED_SQL}
                  OR (NOT n.read AND n.type = 'taskReminder' AND t.assigned_to IS NOT NULL))
       ORDER BY n.created_at DESC`,
      [req.farmId, req.user.uid]
    );
    const notifications = rows.map(serializeNotification);
    const unreadCount = notifications.filter((n) => !n.read).length;

    res.json({ success: true, notifications, unreadCount });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load notifications." });
  }
};

// POST /api/notifications/:id/read — farm-scoped.
const markNotificationRead = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM notifications WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Notification not found." });
    }

    let saved = current;
    if (!current.read) {
      const { rows: updatedRows } = await pool.query(
        `UPDATE notifications SET read = true, read_at = now() WHERE id = $1 RETURNING *`,
        [req.params.id]
      );
      saved = updatedRows[0];
    }

    res.json({ success: true, notification: serializeNotification(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update notification." });
  }
};

// POST /api/notifications/read-all — marks every unread notification in the
// caller's active farm as read. One atomic UPDATE — PostgreSQL has no
// per-write batching limit the way Firestore's 500-write batches did.
const markAllNotificationsRead = async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE notifications SET read = true, read_at = now() WHERE farm_id = $1 AND owner_id = $2 AND read = false`,
      [req.farmId, req.user.uid]
    );
    res.json({ success: true, updated: result.rowCount });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to mark notifications as read." });
  }
};

// ── Caretaker notifications ──────────────────────────────────────────────
// Independent, parallel path alongside the Owner functions above. Scoped to
// the caller's own assigned sows / task visibility rule instead of an entire
// farm, and stored with caretaker_id instead of owner_id so a Caretaker and
// their Owner each have independent read state for the same underlying
// event. Identity is always resolved from the caller's verified Firebase
// uid — never a client-supplied caretakerId/farmId/ownerId.

const normalizeEmail = (email) => (typeof email === "string" ? email.trim().toLowerCase() : "");

// Pure: given every caretaker row that could plausibly belong to the caller
// (plain {id, status, caretakerUid, email} objects — the union of a
// caretaker_uid match and an email match), returns the ids of every
// relationship that grants the caller notification access. Storage-agnostic,
// unchanged from the Firestore version. Exported for unit tests.
const myCaretakerIds = (candidates, uid, email) => {
  const ids = new Set();
  for (const c of candidates) {
    if (c.status === "declined") continue;
    if (c.caretakerUid === uid) {
      ids.add(c.id);
    } else if (!c.caretakerUid && email && c.email === email) {
      ids.add(c.id);
    }
  }
  return [...ids];
};

// Every caretaker relationship id that "belongs" to the caller: directly
// linked (caretaker_uid == uid), plus any not-yet-linked row matching the
// caller's own profile email.
const findMyCaretakerDocs = async (req) => {
  const uid = req.user.uid;
  const email = normalizeEmail(req.userProfile?.email);
  const [linkedResult, byEmailResult] = await Promise.all([
    pool.query(`SELECT id, status, caretaker_uid, email FROM caretakers WHERE caretaker_uid = $1`, [uid]),
    email
      ? pool.query(`SELECT id, status, caretaker_uid, email FROM caretakers WHERE email = $1`, [email])
      : Promise.resolve({ rows: [] }),
  ]);
  const toCandidate = (r) => ({ id: r.id, status: r.status, caretakerUid: r.caretaker_uid, email: r.email });
  const candidates = [...linkedResult.rows.map(toCandidate), ...byEmailResult.rows.map(toCandidate)];
  return myCaretakerIds(candidates, uid, email);
};

// Delegates to the shared, centralized rule in utils/caretakerAccess.js —
// see its own doc comment for the Phase 1 OR-bug fix this enforces (a task
// explicitly assigned to a DIFFERENT caretaker must never leak visibility —
// and therefore never leak a reminder/overdue notification either — via its
// sow's assignment). Kept at this (taskData, caretakerId, sowIsMine)
// signature — a bare caretaker id, not an object — for backward
// compatibility with this file's existing call sites and tests. Exported for
// unit tests.
const isTaskVisibleToCaretaker = (taskData, caretakerId, sowIsMine) =>
  sharedIsTaskVisibleToCaretaker(taskData, { id: caretakerId }, sowIsMine);

/** Farrowing Reminder — same rule as evaluateFarrowingReminder, plus: the
 *  breeding's sow must be assigned to this caretaker. */
const evaluateMyFarrowingReminder = (breeding, breedingId, settings, today, caretakerId, sowIsMine) => {
  if (!sowIsMine) return null;
  if (!settings.farrowingReminders) return null;
  if (breeding.completed) return null;
  if (breeding.pregnancyStatus !== "confirmed") return null;
  if (!breeding.expectedFarrowingDate) return null;

  const prepDays = Number(settings.farrowingPrepDays) || 7;
  const daysUntil = daysBetween(today, breeding.expectedFarrowingDate);
  const suffix = farrowingReminderKeySuffix(daysUntil, prepDays);
  if (suffix === null) return null;

  return {
    eventKey: `myFarrowingReminder_${caretakerId}_${breedingId}${suffix}`,
    notification: {
      type: "farrowingReminder",
      sowId: breeding.sowId ?? null,
      breedingId,
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: breeding.sowNumber || "", days: daysUntil, dueDate: breeding.expectedFarrowingDate },
    },
  };
};

/** Task Reminder — same rule as evaluateTaskNotification's reminder branch,
 *  plus: the task must be visible to this caretaker. */
const evaluateMyTaskReminder = (task, taskId, settings, today, caretakerId, visible, now = Date.now()) => {
  if (!visible) return null;
  if (!settings.taskReminders) return null;
  if (task.completed) return null;
  if (!task.dueDate) return null;

  const daysUntil = daysBetween(today, task.dueDate);
  if (daysUntil === null || daysUntil < 0) return null;

  const offsetMinutes = normalizeTaskReminderMinutes(Number(settings.taskReminderMinutes));
  const triggerAt = reminderTriggerInstant(
    task.dueDate,
    task.dueTime || untimedTaskTime(settings),
    Number.isFinite(offsetMinutes) ? offsetMinutes : 15
  );
  if (triggerAt === null || now < triggerAt) return null;

  return {
    eventKey: `myTaskReminder_${caretakerId}_${taskId}`,
    notification: {
      type: "taskReminder",
      sowId: task.sowId ?? null,
      breedingId: null,
      taskId,
      healthAssessmentId: null,
      data: { taskTitle: task.title || "", days: daysUntil, dueDate: task.dueDate, dueTime: task.dueTime || null },
    },
  };
};

/** Task Overdue — same rule as evaluateTaskNotification's overdue branch,
 *  plus: the task must be visible to this caretaker. */
const evaluateMyTaskOverdue = (task, taskId, settings, today, caretakerId, visible, now = Date.now()) => {
  if (!visible) return null;
  if (!settings.taskReminders) return null;
  if (task.completed) return null;
  if (!task.dueDate) return null;

  if (!isTaskOverdue(task, today, now)) return null;

  return {
    eventKey: `myTaskOverdue_${caretakerId}_${taskId}`,
    notification: {
      type: "taskOverdue",
      sowId: task.sowId ?? null,
      breedingId: null,
      taskId,
      healthAssessmentId: null,
      data: { taskTitle: task.title || "", dueDate: task.dueDate, dueTime: task.dueTime || null },
    },
  };
};

/** Sow Attention — same rule as evaluateSowAttention (high OR medium risk),
 *  plus: the assessed sow must be assigned to this caretaker. Previously
 *  only fired on "high", silently never alerting the Caretaker actually
 *  watching the sow about a medium-risk result the Owner was already seeing
 *  — fixed to match evaluateSowAttention's own gating exactly, including
 *  carrying riskLevel in the payload so the client can render the correct
 *  Medium/High body text instead of defaulting to one of them. */
const evaluateMySowAttention = (assessment, assessmentId, settings, caretakerId, sowIsMine, myUid = null) => {
  if (!sowIsMine) return null;
  if (!settings.sowAttentionAlerts) return null;
  if (assessment.riskLevel !== "high" && assessment.riskLevel !== "medium") return null;
  // Your own check: you already saw the result — no alert for yourself.
  if (myUid && assessment.submittedBy === myUid) return null;

  return {
    eventKey: `mySowAttention_${caretakerId}_${assessmentId}`,
    notification: {
      type: "sowAttention",
      sowId: assessment.sowId ?? null,
      breedingId: assessment.breedingId ?? null,
      taskId: null,
      healthAssessmentId: assessmentId,
      data: { sowNumber: assessment.sowNumber || "", riskLevel: assessment.riskLevel, checkedBy: assessment.submittedByName || "" },
    },
  };
};

// Idempotent create for a Caretaker's own notification. Same ON CONFLICT
// race-free idempotency as upsertNotification above, keyed by caretaker_id
// instead of owner_id.
const upsertMyNotification = async (caretakerId, farmId, eventKey, notification) => {
  await clearIfRescheduled(eventKey, notification.data);
  await pool.query(
    `INSERT INTO notifications (
       event_key, type, farm_id, caretaker_id, sow_id, breeding_id, task_id, health_assessment_id, data
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (event_key) DO NOTHING`,
    [
      eventKey,
      notification.type,
      farmId,
      caretakerId,
      notification.sowId ?? null,
      notification.breedingId ?? null,
      notification.taskId ?? null,
      notification.healthAssessmentId ?? null,
      JSON.stringify(notification.data ?? {}),
    ]
  );
};

// `breedingRows` is optional — when the caller (the scheduler, once per farm
// per tick) has already fetched this farm's breedings, pass them in to avoid
// re-querying the same farm once per caretaker. Omitted, this queries
// PostgreSQL itself exactly as before.
const generateMyFarrowingReminders = async (caretaker, settings, today, assignedSowIds, breedingRows) => {
  const rows =
    breedingRows ??
    (
      await pool.query(
        `SELECT id, sow_id, sow_number, expected_farrowing_date::text AS expected_farrowing_date,
           farrowing_caretaker_id
         FROM breedings WHERE farm_id = $1 AND NOT completed AND pregnancy_status = 'confirmed'`,
        [caretaker.farmId]
      )
    ).rows;
  for (const row of rows) {
    const breeding = {
      sowId: row.sow_id,
      sowNumber: row.sow_number,
      expectedFarrowingDate: row.expected_farrowing_date,
      completed: false,
      pregnancyStatus: "confirmed",
    };
    // Their reminder only when the Owner handed this farrowing to them.
    const sowIsMine =
      Boolean(breeding.sowId) && assignedSowIds.has(breeding.sowId) && row.farrowing_caretaker_id === caretaker.id;
    const result = evaluateMyFarrowingReminder(breeding, row.id, settings, today, caretaker.id, sowIsMine);
    if (result) {
      await upsertMyNotification(caretaker.id, caretaker.farmId, result.eventKey, result.notification);
    }
  }
};

// Heat check reminders for the caretaker's own sows — `rows` optional,
// same pre-fetched pattern as generateMyFarrowingReminders above.
// A caretaker's heat checks come only as Heat Check tasks the Owner gave
// them ("You, unless you give it to a caretaker") — the task reminds them.
// Nothing is generated here any more (kept so the scheduler's call stays
// the same).
const generateMyHeatCheckReminders = async () => {};

// `taskRows` is optional — same pre-fetched pattern as
// generateMyFarrowingReminders above.
const generateMyTaskNotifications = async (caretaker, settings, today, assignedSowIds, now = Date.now(), taskRows) => {
  const rows =
    taskRows ??
    (
      await pool.query(
        `SELECT id, sow_id, assigned_to, created_by, owner_id, title, due_date::text AS due_date, due_time, category, action,
       (SELECT v.category FROM vaccination_records v WHERE v.id = tasks.vaccination_record_id) AS care_category
         FROM tasks WHERE farm_id = $1 AND NOT completed`,
        [caretaker.farmId]
      )
    ).rows;
  for (const row of rows) {
    const task = {
      sowId: row.sow_id,
      assignedTo: row.assigned_to,
      createdBy: row.created_by ?? null,
      ownerId: row.owner_id ?? null,
      action: row.action ?? null,
      title: row.title,
      dueDate: row.due_date,
      dueTime: row.due_time,
      completed: false,
    };
    const visible = isTaskVisibleToCaretaker(task, caretaker.id, Boolean(task.sowId) && assignedSowIds.has(task.sowId));
    const kind = taskKindData(row);
    const reminder = evaluateMyTaskReminder(task, row.id, settings, today, caretaker.id, visible, now);
    if (reminder) {
      Object.assign(reminder.notification.data, kind);
      await upsertMyNotification(caretaker.id, caretaker.farmId, reminder.eventKey, reminder.notification);
      await addTaskKind(reminder.eventKey, kind);
    }
    const overdue = evaluateMyTaskOverdue(task, row.id, settings, today, caretaker.id, visible, now);
    if (overdue) {
      Object.assign(overdue.notification.data, kind);
      await upsertMyNotification(caretaker.id, caretaker.farmId, overdue.eventKey, overdue.notification);
      await addTaskKind(overdue.eventKey, kind);
    }
  }
};

// `assessmentRows` is optional — same pre-fetched pattern as
// generateMyFarrowingReminders above.
const generateMySowAttentionAlerts = async (caretaker, settings, assignedSowIds, assessmentRows) => {
  const rows =
    assessmentRows ??
    (
      await pool.query(
        `SELECT id, sow_id, breeding_id, sow_number, risk_level, submitted_by, submitted_by_name
         FROM health_assessments WHERE farm_id = $1 AND risk_level IN ('high', 'medium') AND undone_at IS NULL`,
        [caretaker.farmId]
      )
    ).rows;
  for (const row of rows) {
    const assessment = {
      sowId: row.sow_id,
      breedingId: row.breeding_id,
      sowNumber: row.sow_number,
      riskLevel: row.risk_level,
      submittedBy: row.submitted_by,
      submittedByName: row.submitted_by_name,
    };
    const sowIsMine = Boolean(assessment.sowId) && assignedSowIds.has(assessment.sowId);
    const result = evaluateMySowAttention(assessment, row.id, settings, caretaker.id, sowIsMine, caretaker.caretakerUid ?? null);
    if (result) {
      await upsertMyNotification(caretaker.id, caretaker.farmId, result.eventKey, result.notification);
    }
  }
};

// GET /api/notifications/mine — Caretaker-only self-service. Also reachable
// by an account with ZERO current caretaker relationships (myIds empty) as
// long as it has at least one direct-uid notification (currently only
// removedFromFarm, see caretakerController.js's removeCaretaker) — a removed
// Caretaker's caretakers row is gone by design, so the usual
// caretaker_id-based lookup alone could never find their farewell
// notification. The 404 below only fires when NEITHER path finds anything,
// preserving the existing "never been a caretaker at all" response exactly.
const getMyNotifications = async (req, res) => {
  try {
    const myIds = await findMyCaretakerDocs(req);

    // Reminder-style generation only runs for a genuinely active relationship.
    const caretakerRow = await findMyActiveCaretaker(req.user.uid);
    if (caretakerRow) {
      const caretaker = { id: caretakerRow.id, farmId: caretakerRow.farm_id, caretakerUid: req.user.uid };

      const settings = await loadNotificationSettings(req.user.uid);

      // Every caretaker works on the whole farm (no sow assignment any more):
      // "Sow needs attention" reaches every caretaker; farrowing and task
      // reminders still follow who was given the work.
      const { rows: sowRows } = await pool.query(
        `SELECT id FROM sows WHERE farm_id = $1 AND NOT archived`,
        [caretaker.farmId]
      );
      const assignedSowIds = new Set(sowRows.map((r) => r.id));

      const today = manilaTodayString();
      await generateMyFarrowingReminders(caretaker, settings, today, assignedSowIds);
      await generateMyTaskNotifications(caretaker, settings, today, assignedSowIds);
      await generateMySowAttentionAlerts(caretaker, settings, assignedSowIds);
      await generateMyHeatCheckReminders(caretaker, settings, today, assignedSowIds);
      await generateMyCareReminders(caretaker, settings, today);
    }

    // No 30-value cap here the way Firestore's "in" operator had — PostgreSQL's
    // ANY($1::text[]) has no such practical limit. recipient_uid is always
    // the SERVER's own resolved req.user.uid — never client-supplied — so
    // this can only ever match the caller's own direct-uid notifications.
    const { rows } = await pool.query(
      `SELECT n.*, ${SETTLED_SQL} AS settled
       FROM notifications n LEFT JOIN tasks t ON t.id = n.task_id LEFT JOIN sows s ON s.id = n.sow_id
       WHERE (n.caretaker_id = ANY($1::text[]) OR recipient_uid = $2)
         AND NOT (${STALE_TASK_REMINDER}
                  OR ${STALE_MY_CARE_REMINDER}
                  OR ${SUPERSEDED_SQL}
                  OR (NOT n.read AND n.type IN ('taskReminder', 'taskOverdue')
                      AND t.assigned_to IS NOT NULL AND t.assigned_to IS DISTINCT FROM n.caretaker_id))
       ORDER BY n.created_at DESC`,
      [myIds, req.user.uid]
    );

    if (myIds.length === 0 && rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No caretaker relationship found for this account.",
      });
    }

    const notifications = rows.map(serializeNotification);
    const unreadCount = notifications.filter((n) => !n.read).length;

    res.json({ success: true, notifications, unreadCount });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load notifications." });
  }
};

// POST /api/notifications/mine/:id/read — Caretaker-only self-service. No
// early myIds-empty 404 here (unlike before) — a removed Caretaker with zero
// current caretaker relationships can still own a direct-uid notification
// (recipient_uid), checked below alongside the usual caretaker_id match.
const markMyNotificationRead = async (req, res) => {
  try {
    const myIds = await findMyCaretakerDocs(req);

    const { rows } = await pool.query(`SELECT * FROM notifications WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    const owned = current && (myIds.includes(current.caretaker_id) || current.recipient_uid === req.user.uid);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Notification not found." });
    }

    let saved = current;
    if (!current.read) {
      const { rows: updatedRows } = await pool.query(
        `UPDATE notifications SET read = true, read_at = now() WHERE id = $1 RETURNING *`,
        [req.params.id]
      );
      saved = updatedRows[0];
    }

    res.json({ success: true, notification: serializeNotification(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update notification." });
  }
};

// POST /api/notifications/mine/read-all — Caretaker-only self-service. No
// early myIds-empty 404 here (unlike before) — a removed Caretaker with zero
// current caretaker relationships can still own a direct-uid notification
// (recipient_uid), which this now also matches.
const markAllMyNotificationsRead = async (req, res) => {
  try {
    const myIds = await findMyCaretakerDocs(req);

    const result = await pool.query(
      `UPDATE notifications SET read = true, read_at = now()
       WHERE (caretaker_id = ANY($1::text[]) OR recipient_uid = $2) AND read = false`,
      [myIds, req.user.uid]
    );

    res.json({ success: true, updated: result.rowCount });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to mark notifications as read." });
  }
};

/** A health check just saved as high / medium risk: "Sow needs attention"
 *  goes out now — not at the next scheduler pass (up to 15 minutes) — to the
 *  farm's Owner and every active caretaker, each by their own setting (the
 *  same idempotent path, so the scheduler never repeats it). Best-effort. */
const notifySowAttentionNow = async (farmId) => {
  const { rows: farmRows } = await pool.query(`SELECT owner_id FROM farms WHERE id = $1`, [farmId]);
  const ownerId = farmRows[0]?.owner_id;
  if (ownerId) {
    const settings = await loadNotificationSettings(ownerId);
    await generateSowAttentionAlerts({ farmId, user: { uid: ownerId } }, settings);
  }
  const { rows: caretakers } = await pool.query(
    `SELECT id, caretaker_uid FROM caretakers WHERE farm_id = $1 AND status = 'active' AND caretaker_uid IS NOT NULL`,
    [farmId]
  );
  if (caretakers.length) {
    const { rows: sowRows } = await pool.query(`SELECT id FROM sows WHERE farm_id = $1 AND NOT archived`, [farmId]);
    const farmSowIds = new Set(sowRows.map((r) => r.id));
    for (const c of caretakers) {
      const settings = await loadNotificationSettings(c.caretaker_uid);
      await generateMySowAttentionAlerts({ id: c.id, farmId, caretakerUid: c.caretaker_uid }, settings, farmSowIds);
    }
  }
  require("../utils/pushSender").requestPushSend(0);
};

module.exports = {
  notifySowAttentionNow,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getMyNotifications,
  markMyNotificationRead,
  markAllMyNotificationsRead,
  // Exported for unit tests only (backend/test/notificationController.test.js).
  evaluateFarrowingReminder,
  evaluateTaskNotification,
  evaluateSowAttention,
  evaluateHeatCheckReminder,
  ownerHeatCheckReminder,
  evaluateCareReminder,
  evaluatePregnancyDecisionDue,
  evaluateMyFarrowingReminder,
  evaluateMyTaskReminder,
  evaluateMyTaskOverdue,
  evaluateMySowAttention,
  myCaretakerIds,
  isTaskVisibleToCaretaker,
  daysBetween,
  reminderTriggerInstant,
  manilaTodayString,
  inFarm,
  DEFAULT_NOTIFICATION_SETTINGS,
  normalizeTaskReminderMinutes,
  serializeNotification,
  SETTLED_SQL,
  SUPERSEDED_SQL,
  // Exported for reuse by the proactive scheduler (backend/src/jobs/
  // notificationScheduler.js) — the SAME generation path GET /api/notifications
  // and GET /api/notifications/mine use, so a scheduler tick and an on-demand
  // poll can never create duplicates (both go through the same idempotent
  // upsertNotification/upsertMyNotification, keyed by event_key).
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
  // Reused by upcomingRemindersController.js (the phone's own reminders).
  loadNotificationSettings,
  farrowingReminderKeySuffix,
  untimedTaskTime,
  OVERDUE_AFTER_MINUTES,
  OWNER_CARE_PLANS_SQL,
  MY_PEN_PREP_SQL,
};
