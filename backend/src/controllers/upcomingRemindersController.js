// Upcoming reminders — the phone shows them itself, on the minute (2026-10-23).
//
// The same rules as the 🔔 reminders (notificationController.js), looked
// ahead HORIZON_DAYS: each one with the moment it's due and its pop-up text
// in the person's language. The phone schedules them, so a reminder comes on
// time — at night too, when the server's checks pause for the free-tier
// database, and without internet. The server's own pop-up for a reminder the
// phone already planned is skipped on the phone (same eventKey), so nothing
// comes twice.
//
// Only reminders whose moment is still ahead are listed: one that's already
// due is the 🔔 list's (and the server pop-up's) job, as before.

const { pool } = require("../config/postgres");
const { findMyActiveCaretaker } = require("../utils/caretakerAccess");
const { addDays, REMINDER_FROM_HOUR } = require("../utils/pregnancyCheck");
const { pushTextFor } = require("../utils/pushText");
const { withFarmName } = require("../utils/pushSender");
const {
  daysBetween,
  reminderTriggerInstant,
  manilaTodayString,
  normalizeTaskReminderMinutes,
  isTaskVisibleToCaretaker,
  evaluateHeatCheckReminder,
  evaluatePregnancyDecisionDue,
  loadNotificationSettings,
  loadWaitingBreedings,
  farrowingReminderKeySuffix,
  untimedTaskTime,
  OVERDUE_AFTER_MINUTES,
  OWNER_CARE_PLANS_SQL,
  MY_PEN_PREP_SQL,
} = require("./notificationController");

/** How far ahead the phone plans (it plans again each time the app opens). */
const HORIZON_DAYS = 7;
/** Android keeps a limited number of planned notifications per app. */
const MAX_REMINDERS = 100;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** The instant of a Philippine-time date + "HH:mm". */
const at = (date, hhmm) => Date.parse(`${date}T${hhmm}:00+08:00`);
/** The Philippine-time date of an instant. */
const manilaDay = (ms) => new Date(ms + 8 * HOUR_MS).toISOString().slice(0, 10);

/** The person's morning time ("06:00"): heat checks, care, farrowing and
 *  untimed tasks remind then. */
const morningOf = (settings) => {
  const hour = Number.isInteger(settings.heatCheckReminderHour) ? settings.heatCheckReminderHour : REMINDER_FROM_HOUR;
  return `${String(hour).padStart(2, "0")}:00`;
};

/** Pure: a task's "coming up" and "overdue" moments still ahead. `keys` =
 *  { reminder, overdue } event keys (reminder null: none — an Owner's task
 *  given to a caretaker reminds the caretaker). */
const planTask = (task, settings, now, keys) => {
  if (!settings.taskReminders || task.completed || !task.dueDate) return [];
  const minutes = normalizeTaskReminderMinutes(Number(settings.taskReminderMinutes));
  const remindAt = reminderTriggerInstant(
    task.dueDate,
    task.dueTime || untimedTaskTime(settings),
    Number.isFinite(minutes) ? minutes : 15
  );
  // Timed: an hour after its time. Untimed: the next morning.
  const overdueAt = task.dueTime
    ? reminderTriggerInstant(task.dueDate, task.dueTime, 0) + OVERDUE_AFTER_MINUTES * 60_000
    : at(addDays(task.dueDate, 1), morningOf(settings));
  const out = [];
  if (keys.reminder && remindAt !== null && remindAt > now) {
    out.push({
      eventKey: keys.reminder,
      at: remindAt,
      notification: {
        type: "taskReminder",
        data: {
          taskTitle: task.title || "",
          days: daysBetween(manilaDay(remindAt), task.dueDate),
          dueDate: task.dueDate,
          dueTime: task.dueTime || null,
        },
      },
    });
  }
  if (keys.overdue && Number.isFinite(overdueAt) && overdueAt > now) {
    out.push({
      eventKey: keys.overdue,
      at: overdueAt,
      notification: {
        type: "taskOverdue",
        data: { taskTitle: task.title || "", dueDate: task.dueDate, dueTime: task.dueTime || null },
      },
    });
  }
  return out;
};

/** Pure: a confirmed breeding's farrowing reminders ahead — "soon", "today"
 *  and "late", each on the morning it first applies. `keyOf(suffix)` = the
 *  event key. */
const planFarrowing = (breeding, breedingId, settings, today, now, keyOf) => {
  if (!settings.farrowingReminders || !breeding.expectedFarrowingDate) return [];
  const prepDays = Number(settings.farrowingPrepDays) || 7;
  const due = breeding.expectedFarrowingDate;
  const morning = morningOf(settings);
  const out = [];
  let previous = farrowingReminderKeySuffix(daysBetween(addDays(today, -1), due), prepDays);
  for (let i = 0; i <= HORIZON_DAYS; i++) {
    const day = addDays(today, i);
    const days = daysBetween(day, due);
    const suffix = farrowingReminderKeySuffix(days, prepDays);
    const when = at(day, morning);
    if (suffix !== null && suffix !== previous && when > now) {
      out.push({
        eventKey: keyOf(suffix),
        at: when,
        notification: {
          type: "farrowingReminder",
          data: { sowNumber: breeding.sowNumber || "", days, dueDate: due },
        },
      });
    }
    previous = suffix;
  }
  return out;
};

/** Pure: a waiting breeding's heat check reminders (Day 18 / last day /
 *  Day 38 / last day) and "Decide her pregnancy", each on the morning it
 *  first applies. `withHeatCheck` false: only the decision (a Heat Check
 *  task reminds whoever has it instead). */
const planHeatChecks = (row, settings, today, now, withHeatCheck = true) => {
  if (settings.heatCheckReminders === false) return [];
  const morning = morningOf(settings);
  const seen = new Set();
  const out = [];
  for (let i = -1; i <= HORIZON_DAYS; i++) {
    const day = addDays(today, i);
    const found = [
      withHeatCheck ? evaluateHeatCheckReminder(row, settings, day, "", 23) : null,
      evaluatePregnancyDecisionDue(row, settings, day, 23),
    ];
    for (const result of found) {
      if (!result || seen.has(result.eventKey)) continue;
      seen.add(result.eventKey);
      const when = at(day, morning);
      if (i >= 0 && when > now) {
        out.push({ eventKey: result.eventKey, at: when, notification: { type: result.notification.type, data: result.notification.data } });
      }
    }
  }
  return out;
};

/** Pure: a care plan's "due today" (its morning) and "overdue" (the next
 *  morning). `keyOf(type)` = the event key. */
const planCare = (plan, settings, now, keyOf) => {
  if (!settings.taskReminders || !plan.scheduledDate) return [];
  const morning = morningOf(settings);
  const data = {
    planId: plan.id,
    name: plan.name || "",
    category: plan.category || "",
    sowNumber: plan.sowNumber || "",
    dueDate: plan.scheduledDate,
  };
  return [
    { type: "careDue", when: at(plan.scheduledDate, morning) },
    { type: "careOverdue", when: at(addDays(plan.scheduledDate, 1), morning) },
  ]
    .filter(({ when }) => when > now)
    .map(({ type, when }) => ({ eventKey: keyOf(type), at: when, notification: { type, data } }));
};

/** What the phone gets: the moment, the pop-up text (as it will read then,
 *  with the farm's name for an Owner with several farms), its farm, and
 *  `sig` — the due date/time it was planned for, so a moved task's new
 *  reminder isn't mistaken for the old one. */
const toReply = (item, lang) => {
  const data = item.notification.data || {};
  const { title, body } = pushTextFor(
    { type: item.notification.type, data, created_at: manilaDay(item.at) },
    { lang, now: item.at }
  );
  return {
    eventKey: item.eventKey,
    type: item.notification.type,
    at: new Date(item.at).toISOString(),
    title: withFarmName(title, item.farmName ?? null),
    body,
    sig: reminderSig(data),
    farmId: item.farmId ?? null,
  };
};

/** Pure: a reminder's due date/time fingerprint (also sent with the server's
 *  pop-up — pushSender.js). */
const reminderSig = (data) => `${data?.dueDate ?? ""}|${data?.dueTime ?? ""}`;

/** Pure: the list the phone schedules — in order, within the horizon. */
const finish = (items, now, lang) =>
  items
    .filter((item) => item.at > now && item.at <= now + HORIZON_DAYS * DAY_MS)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_REMINDERS)
    .map((item) => toReply(item, lang));

const languageOf = async (uid) => {
  const { rows } = await pool.query(`SELECT language FROM users WHERE uid = $1`, [uid]);
  return rows[0]?.language === "tl" ? "tl" : "en";
};

/** One farm's reminders ahead for its Owner. */
const ownerFarmItems = async (farmId, uid, settings, today, now, horizon) => {
  const items = [];

  const { rows: tasks } = await pool.query(
    `SELECT id, title, due_date::text AS due_date, due_time, assigned_to
     FROM tasks WHERE farm_id = $1 AND owner_id = $2 AND NOT completed
       AND due_date BETWEEN $3::date AND $4::date`,
    [farmId, uid, addDays(today, -1), horizon]
  );
  for (const row of tasks) {
    const task = { title: row.title, dueDate: row.due_date, dueTime: row.due_time, completed: false };
    items.push(
      ...planTask(task, settings, now, {
        // "Coming up" goes to whoever does it; the Owner still hears "overdue".
        reminder: row.assigned_to ? null : `taskReminder_${row.id}`,
        overdue: `taskOverdue_${row.id}`,
      })
    );
  }

  const { rows: breedings } = await pool.query(
    `SELECT id, sow_number, expected_farrowing_date::text AS expected_farrowing_date
     FROM breedings WHERE farm_id = $1 AND owner_id = $2 AND NOT completed AND pregnancy_status = 'confirmed'
       AND farrowing_caretaker_id IS NULL`,
    [farmId, uid]
  );
  for (const row of breedings) {
    const breeding = { sowNumber: row.sow_number, expectedFarrowingDate: row.expected_farrowing_date };
    items.push(...planFarrowing(breeding, row.id, settings, today, now, (suffix) => `farrowingReminder_${row.id}${suffix}`));
  }

  for (const row of await loadWaitingBreedings(farmId)) {
    if (row.owner_id && row.owner_id !== uid) continue;
    items.push(...planHeatChecks(row, settings, today, now, !row.has_heat_task));
  }

  const { rows: plans } = await pool.query(
    OWNER_CARE_PLANS_SQL.replace("AND v.scheduled_date <= $3::date", "AND v.scheduled_date <= $4::date"),
    [farmId, uid, today, horizon]
  );
  for (const row of plans) {
    const plan = { id: row.id, name: row.name, category: row.category, sowNumber: row.sow_number, scheduledDate: row.scheduled_date };
    items.push(...planCare(plan, settings, now, (type) => `${type}_${row.id}`));
  }
  return items;
};

// GET /api/notifications/upcoming — the Owner's reminders ahead, on every
// farm they own (not archived): the phone shows them all on time, each
// named with its farm when there are several.
const listUpcomingReminders = async (req, res) => {
  try {
    const uid = req.user.uid;
    const settings = await loadNotificationSettings(uid);
    const now = Date.now();
    const today = manilaTodayString();
    const horizon = addDays(today, HORIZON_DAYS);

    const { rows: farms } = await pool.query(
      `SELECT id, farm_name FROM farms WHERE owner_id = $1 AND status <> 'archived' ORDER BY created_at`,
      [uid]
    );
    const named = farms.length > 1;
    const items = [];
    for (const farm of farms) {
      for (const item of await ownerFarmItems(farm.id, uid, settings, today, now, horizon)) {
        items.push({ ...item, farmId: farm.id, farmName: named ? farm.farm_name : null });
      }
    }

    res.json({ success: true, reminders: finish(items, now, await languageOf(uid)) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load upcoming reminders." });
  }
};

// GET /api/notifications/mine/upcoming — the Caretaker's reminders ahead:
// the tasks they can see, the farrowings and pen cleaning given to them.
const listMyUpcomingReminders = async (req, res) => {
  try {
    const uid = req.user.uid;
    const caretakerRow = await findMyActiveCaretaker(uid);
    if (!caretakerRow) return res.json({ success: true, reminders: [] });
    const cid = caretakerRow.id;
    const farmId = caretakerRow.farm_id;
    const settings = await loadNotificationSettings(uid);
    const now = Date.now();
    const today = manilaTodayString();
    const horizon = addDays(today, HORIZON_DAYS);
    const items = [];

    const { rows: sowRows } = await pool.query(`SELECT id FROM sows WHERE farm_id = $1 AND NOT archived`, [farmId]);
    const farmSowIds = new Set(sowRows.map((r) => r.id));

    const { rows: tasks } = await pool.query(
      `SELECT id, sow_id, assigned_to, created_by, owner_id, title, due_date::text AS due_date, due_time, action
       FROM tasks WHERE farm_id = $1 AND NOT completed AND due_date BETWEEN $2::date AND $3::date`,
      [farmId, addDays(today, -1), horizon]
    );
    for (const row of tasks) {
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
      if (!isTaskVisibleToCaretaker(task, cid, Boolean(task.sowId) && farmSowIds.has(task.sowId))) continue;
      items.push(
        ...planTask(task, settings, now, { reminder: `myTaskReminder_${cid}_${row.id}`, overdue: `myTaskOverdue_${cid}_${row.id}` })
      );
    }

    const { rows: breedings } = await pool.query(
      `SELECT id, sow_id, sow_number, expected_farrowing_date::text AS expected_farrowing_date
       FROM breedings WHERE farm_id = $1 AND NOT completed AND pregnancy_status = 'confirmed'
         AND farrowing_caretaker_id = $2`,
      [farmId, cid]
    );
    for (const row of breedings) {
      if (!row.sow_id || !farmSowIds.has(row.sow_id)) continue;
      const breeding = { sowNumber: row.sow_number, expectedFarrowingDate: row.expected_farrowing_date };
      items.push(
        ...planFarrowing(breeding, row.id, settings, today, now, (suffix) => `myFarrowingReminder_${cid}_${row.id}${suffix}`)
      );
    }

    // Their pen cleaning / pen move (the whole look-ahead, not just today).
    const { rows: plans } = await pool.query(MY_PEN_PREP_SQL, [farmId, cid, horizon]);
    for (const row of plans) {
      const plan = { id: row.id, name: row.name, category: row.category, sowNumber: row.sow_number, scheduledDate: row.scheduled_date };
      items.push(...planCare(plan, settings, now, (type) => `my_${cid}_${type}_${row.id}`));
    }

    res.json({ success: true, reminders: finish(items, now, await languageOf(uid)) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load upcoming reminders." });
  }
};

module.exports = {
  listUpcomingReminders,
  listMyUpcomingReminders,
  // Exported for unit tests (pure).
  planTask,
  planFarrowing,
  planHeatChecks,
  planCare,
  finish,
  reminderSig,
  HORIZON_DAYS,
};
