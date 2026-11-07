// Push pop-ups (Android, Firebase Cloud Messaging) for new notifications.
//
// No polling: the database is only asked when something may have just made
// a notification — after a change request (a caretaker finishing a task,
// adding a note …), after the 🔔 list is opened (it makes due reminders), and
// after each scheduler pass. A free-tier database must be left to sleep, so
// there is never a timer that queries on its own.
//
// Each new notification is claimed once (notifications.pushed_at), so it
// never pops up twice — even with two server processes. Only ones made in
// the last LOOKBACK are sent: older notifications never pop up.

const { pool } = require("../config/postgres");
const { pushTextFor } = require("./pushText");
const { webIconUrl } = require("./webPushIcon");

const LOOKBACK_MINUTES = 30;
const BATCH = 200;
// The phone's channel for these pop-ups (created by the app).
const ANDROID_CHANNEL = "sow2track_alerts";

// Reminders the phone schedules itself (upcomingRemindersController.js):
// their pop-up goes as data only, and the phone shows it only when it
// hadn't planned that reminder (a task added on the website while the app
// was closed …) — never twice.
const PHONE_PLANNED_TYPES = new Set([
  "taskReminder",
  "taskOverdue",
  "farrowingReminder",
  "heatCheckDue",
  "secondHeatCheckDue",
  "heatCheckLastDay",
  "pregnancyDecisionDue",
  "careDue",
  "careOverdue",
]);

/** Pure: the FCM message for one notification. A phone-planned reminder:
 *  data only (title, body, eventKey, sig) — the phone decides. */
const messageOf = (row, { title, body }) => {
  if (PHONE_PLANNED_TYPES.has(row.type)) {
    const data = row.data && typeof row.data === "object" ? row.data : {};
    return {
      data: {
        ...dataOf(row),
        local: "1",
        eventKey: String(row.event_key ?? ""),
        sig: `${data.dueDate ?? ""}|${data.dueTime ?? ""}`,
        title,
        body,
      },
      android: { priority: "high" },
    };
  }
  return {
    notification: { title, body },
    data: dataOf(row),
    android: {
      priority: "high",
      notification: { channelId: ANDROID_CHANNEL, tag: row.id },
    },
  };
};

/** Pure: the same notification for a browser (Web pop-ups). Data only — the
 *  website's service worker shows it (title, text, the 🔔 list's icon) and,
 *  on a click, opens that notification as the 🔔 list does. Reminders the
 *  phone plans itself still pop up here (a browser plans nothing). */
const webMessageOf = (row, { title, body }) => ({
  data: { ...dataOf(row), title, body, icon: webIconUrl(row) },
  webpush: { headers: { Urgency: "high", TTL: "86400" } },
});

/** PUSH_NOTIFICATIONS=off (or false / 0) turns pop-ups off; never in tests. */
const pushDisabled = () =>
  Boolean(process.env.NODE_TEST_CONTEXT) ||
  /^(off|false|0|no)$/i.test(String(process.env.PUSH_NOTIFICATIONS ?? "").trim());

// Loaded only when sending — so tests and scripts never need the Firebase key.
let messaging = null;
const getMessagingClient = () => {
  if (!messaging) {
    require("../config/firebase"); // initializes the Firebase app
    messaging = require("firebase-admin/messaging").getMessaging();
  }
  return messaging;
};

/** New notifications not pushed yet — each claimed by this pass only. */
const claimNew = async () => {
  const { rows } = await pool.query(
    `UPDATE notifications SET pushed_at = now()
     WHERE id IN (
       SELECT id FROM notifications
       WHERE pushed_at IS NULL AND created_at > now() - make_interval(mins => $1)
       ORDER BY created_at
       LIMIT $2
       FOR UPDATE SKIP LOCKED
     )
     RETURNING id, event_key, type, farm_id, owner_id, caretaker_id, recipient_uid, task_id, sow_id, breeding_id,
               health_assessment_id, data, created_at::text AS created_at`,
    [LOOKBACK_MINUTES, BATCH]
  );
  return rows;
};

/** Pure: who gets the pop-up (a user uid) and from which side — the same
 *  person whose 🔔 list shows it. null: nobody to send to. */
const recipientOf = (row, caretakerUidById) => {
  if (row.owner_id) return { uid: row.owner_id, forCaretaker: false };
  if (row.recipient_uid) return { uid: row.recipient_uid, forCaretaker: true };
  const uid = row.caretaker_id ? caretakerUidById.get(row.caretaker_id) : null;
  return uid ? { uid, forCaretaker: true } : null;
};

/** Pure: a row the 🔔 list wouldn't show to that person (a reminder about a
 *  task that is someone else's) — no pop-up either. */
const hiddenFromList = (row, recipient, taskAssigneeById) => {
  if (!row.task_id || !["taskReminder", "taskOverdue"].includes(row.type)) return false;
  const assignee = taskAssigneeById.get(row.task_id) ?? null;
  if (!recipient.forCaretaker) return row.type === "taskReminder" && assignee !== null;
  return assignee !== null && assignee !== row.caretaker_id;
};

/** Pure: something a caretaker did, told to the Owner (a task done, a check
 *  or care recorded, a leave request…) — the bell's "Caretaker" tab rule:
 *  it names the caretaker and isn't the Owner's own doing. */
const isCaretakerUpdate = (row, recipient) => {
  if (recipient.forCaretaker) return false;
  const data = row.data && typeof row.data === "object" ? row.data : {};
  return data.byOwner !== true && typeof data.caretakerName === "string" && data.caretakerName.trim() !== "";
};

/** Pure: no pop-up — the Owner turned "Caretaker updates" off (it still
 *  shows in their 🔔 list). */
const mutedByOwner = (row, recipient, settings) =>
  settings?.caretakerActivity === false && isCaretakerUpdate(row, recipient);

/** Pure: an Owner with 2+ farms sees which farm it's about —
 *  "Green Valley Farm · Farrowing today". One farm (or none known): as is. */
const withFarmName = (title, farmName) => (farmName ? `${farmName} · ${title}` : title);

/** Pure: the farm name to show for this pop-up, or null — only for an Owner
 *  with more than one farm (caretakers belong to one farm). */
const farmLabelOf = (row, recipient, farmsByOwner) => {
  if (recipient.forCaretaker || !row.farm_id) return null;
  const farms = farmsByOwner.get(recipient.uid) ?? [];
  if (farms.length < 2) return null;
  return farms.find((f) => f.id === row.farm_id)?.name || null;
};

/** Pure: the FCM data the app needs to open the right screen. Strings only. */
const dataOf = (row) => {
  const out = { notificationId: row.id, type: row.type };
  for (const [key, value] of [
    // Tapping it opens this farm's 🔔 (an Owner with several farms).
    ["farmId", row.farm_id],
    ["taskId", row.task_id],
    ["sowId", row.sow_id],
    ["breedingId", row.breeding_id],
    ["healthAssessmentId", row.health_assessment_id],
  ]) {
    if (value) out[key] = String(value);
  }
  return out;
};

const DEAD_TOKEN = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/invalid-argument",
]);

const sendPendingPushes = async () => {
  const rows = await claimNew();
  if (rows.length === 0) return 0;

  const caretakerIds = [...new Set(rows.map((r) => r.caretaker_id).filter(Boolean))];
  const taskIds = [...new Set(rows.map((r) => r.task_id).filter(Boolean))];
  const [{ rows: caretakers }, { rows: tasks }] = await Promise.all([
    caretakerIds.length
      ? pool.query(`SELECT id, caretaker_uid FROM caretakers WHERE id = ANY($1::text[])`, [caretakerIds])
      : { rows: [] },
    taskIds.length
      ? pool.query(`SELECT id, assigned_to FROM tasks WHERE id = ANY($1::text[])`, [taskIds])
      : { rows: [] },
  ]);
  const caretakerUidById = new Map(caretakers.map((c) => [c.id, c.caretaker_uid]));
  const taskAssigneeById = new Map(tasks.map((t) => [t.id, t.assigned_to]));

  const jobs = rows
    .map((row) => ({ row, recipient: recipientOf(row, caretakerUidById) }))
    .filter(({ row, recipient }) => recipient && !hiddenFromList(row, recipient, taskAssigneeById));
  if (jobs.length === 0) return 0;

  const uids = [...new Set(jobs.map((j) => j.recipient.uid))];
  const { rows: tokenRows } = await pool.query(
    `SELECT p.token, p.platform, p.user_uid, u.language, u.notification_settings
     FROM push_tokens p JOIN users u ON u.uid = p.user_uid
     WHERE p.user_uid = ANY($1::text[])`,
    [uids]
  );
  const tokensByUid = new Map();
  const languageByUid = new Map();
  const settingsByUid = new Map();
  for (const r of tokenRows) {
    if (!tokensByUid.has(r.user_uid)) tokensByUid.set(r.user_uid, []);
    tokensByUid.get(r.user_uid).push({ token: r.token, web: r.platform === "web" });
    languageByUid.set(r.user_uid, r.language);
    settingsByUid.set(r.user_uid, r.notification_settings || {});
  }

  // Owners' farms (not archived), to name the farm when they have several.
  const ownerUids = [...new Set(jobs.filter((j) => !j.recipient.forCaretaker).map((j) => j.recipient.uid))];
  const farmsByOwner = new Map();
  if (ownerUids.length) {
    const { rows: farmRows } = await pool.query(
      `SELECT id, farm_name, owner_id FROM farms WHERE owner_id = ANY($1::text[]) AND status <> 'archived'`,
      [ownerUids]
    );
    for (const f of farmRows) {
      if (!farmsByOwner.has(f.owner_id)) farmsByOwner.set(f.owner_id, []);
      farmsByOwner.get(f.owner_id).push({ id: f.id, name: f.farm_name });
    }
  }

  const dead = [];
  let sent = 0;
  for (const { row, recipient } of jobs) {
    const tokens = tokensByUid.get(recipient.uid);
    if (!tokens?.length) continue;
    if (mutedByOwner(row, recipient, settingsByUid.get(recipient.uid))) continue;
    const text = pushTextFor(row, { lang: languageByUid.get(recipient.uid) });
    const title = withFarmName(text.title, farmLabelOf(row, recipient, farmsByOwner));
    const { body } = text;
    // Phones as before; browsers their own kind of message.
    for (const [list, message] of [
      [tokens.filter((x) => !x.web).map((x) => x.token), messageOf(row, { title, body })],
      [tokens.filter((x) => x.web).map((x) => x.token), webMessageOf(row, { title, body })],
    ]) {
      if (!list.length) continue;
      const response = await getMessagingClient().sendEachForMulticast({ tokens: list, ...message });
      response.responses.forEach((r, i) => {
        if (r.success) sent += 1;
        else if (DEAD_TOKEN.has(r.error?.code)) dead.push(list[i]);
      });
    }
  }
  if (dead.length) await pool.query(`DELETE FROM push_tokens WHERE token = ANY($1::text[])`, [dead]);
  return sent;
};

// One pass at a time; a request that comes in while one runs queues one more.
let running = false;
let runAgain = false;
let timer = null;

const runNow = async () => {
  if (running) {
    runAgain = true;
    return;
  }
  running = true;
  try {
    do {
      runAgain = false;
      await sendPendingPushes();
    } while (runAgain);
  } catch (error) {
    // Never breaks the request or the scheduler; the next pass retries any
    // new notification (a claimed one is not resent).
    console.error("pushSender:", error.message || error);
  } finally {
    running = false;
  }
};

/** Ask for a pass shortly (requests close together share one). */
const requestPushSend = (delayMs = 1500) => {
  if (pushDisabled()) return;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void runNow();
  }, delayMs);
  timer.unref?.();
};

/** Express middleware: after a change request (or opening the 🔔 list),
 *  send any pop-ups it made. */
const pushAfterResponse = (req, res, next) => {
  res.on("finish", () => {
    if (res.statusCode >= 400) return;
    if (req.method !== "GET" || req.originalUrl.startsWith("/api/notifications")) requestPushSend();
  });
  next();
};

module.exports = {
  requestPushSend,
  pushAfterResponse,
  sendPendingPushes,
  // exported for unit tests (pure)
  recipientOf,
  hiddenFromList,
  isCaretakerUpdate,
  mutedByOwner,
  dataOf,
  messageOf,
  webMessageOf,
  withFarmName,
  farmLabelOf,
  PHONE_PLANNED_TYPES,
};
