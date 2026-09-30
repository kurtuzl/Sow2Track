const { logFirestoreError } = require("../utils/logFirestoreError");
const { db } = require("../config/firebase");

const NOTIFICATIONS = "notifications";

const notificationsCollection = () => db.collection(NOTIFICATIONS);
const breedingsCollection = () => db.collection("breedings");
const tasksCollection = () => db.collection("tasks");
const healthAssessmentsCollection = () => db.collection("healthAssessments");
const usersCollection = () => db.collection("users");
const caretakersCollection = () => db.collection("caretakers");
const sowsCollection = () => db.collection("sows");

// Phase 4 — In-app Notifications (lazy/on-demand generation, no background
// scheduler — see the Phase 4 checkpoint report). `GET /api/notifications`
// both generates any missing notifications for the caller's own farm AND
// returns the list, in one request. Nothing runs while the app is closed.
//
// Mirrors userController.js's DEFAULT_NOTIFICATION_SETTINGS exactly, kept as
// a local copy (not imported) so this file never needs to modify
// userController.js's exports — its preference read/write contract is
// intentionally left untouched by Phase 4.
const DEFAULT_NOTIFICATION_SETTINGS = {
  farrowingReminders: true,
  taskReminders: true,
  sowAttentionAlerts: true,
  caretakerActivity: true,
  farrowingPrepDays: 7,
  taskReminderDays: 1,
  taskReminderMinutes: 15,
};

// Requirement 20 — see userController.js's identical helper: "1 day before"
// (1440) is no longer a valid option, so any account with that value already
// stored reads back as the new default (15) instead, with no data migration.
const normalizeTaskReminderMinutes = (minutes) =>
  (minutes === 1440 ? 15 : minutes);

// A document belongs to the request's active farm — the same ownership check
// used by every other farm-scoped controller (taskController.js,
// breedingController.js, healthAssessmentController.js).
const inFarm = (data, req) =>
  data && data.farmId === req.farmId && data.ownerId === req.user.uid;

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

// Philippine-time (UTC+8) calendar day — mirrors
// healthAssessmentController.js's manilaToday().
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
// dueTime, anchored to Philippine time (+08:00) — the same convention
// `dueDate`/`dueTime` are entered/stored in (taskController.js). Unlike
// `daysBetween`, this resolves to a real UTC instant, comparable directly
// against `Date.now()`/a scheduler tick with no separate "today" shifting
// needed. Returns null for an unparseable date/time.
const reminderTriggerInstant = (dueDate, dueTime, offsetMinutes) => {
  const taskInstant = Date.parse(`${dueDate}T${dueTime}:00+08:00`);
  if (Number.isNaN(taskInstant)) return null;
  return taskInstant - offsetMinutes * 60_000;
};

// ── Pure decision logic (exported for unit testing without Firestore) ──────
//
// Each `evaluate*` function takes the already-fetched source document data
// plus the caller's notification settings and today's date, and returns
// either `null` (nothing to notify) or `{ eventKey, notification }` — the
// deterministic idempotency key and the payload to store. No Firestore
// access happens in these functions, which is what makes them unit-testable.

/** Farrowing Reminders — one per active, confirmed breeding cycle, once its
 *  expected farrowing date is within the configured `farrowingPrepDays`. */
const evaluateFarrowingReminder = (breeding, breedingId, settings, today) => {
  if (!settings.farrowingReminders) return null;
  if (breeding.completed) return null;
  if (breeding.pregnancyStatus !== "confirmed") return null;
  if (!breeding.expectedFarrowingDate) return null;

  const prepDays = Number(settings.farrowingPrepDays) || 7;
  const daysUntil = daysBetween(today, breeding.expectedFarrowingDate);
  if (daysUntil === null || daysUntil < 0 || daysUntil > prepDays) return null;

  return {
    eventKey: `farrowingReminder_${breedingId}`,
    notification: {
      type: "farrowingReminder",
      sowId: breeding.sowId ?? null,
      breedingId,
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: breeding.sowNumber || "", days: daysUntil },
    },
  };
};

/** Task Reminders / Task Overdue — one per active task: an "upcoming"
 *  reminder once `now` reaches `taskReminderMinutes` before the task's exact
 *  dueDate+dueTime (Phase 4G — replaces the old whole-day `taskReminderDays`
 *  window), or an "overdue" one once its calendar due date has passed — both
 *  gated by the single `taskReminders` toggle (Phase 2 has no separate
 *  overdue-only preference). The overdue check is untouched (still whole-day,
 *  via `daysBetween`) and always takes priority: a task the overdue branch
 *  already claims never also produces a reminder, exactly as before —
 *  `taskReminderDays` itself is no longer read here (frozen, Phase 2 legacy;
 *  see userController.js's DEFAULT_NOTIFICATION_SETTINGS comment). */
const evaluateTaskNotification = (task, taskId, settings, today, now = Date.now()) => {
  if (!settings.taskReminders) return null;
  if (task.completed) return null;
  if (!task.dueDate) return null;

  const daysUntil = daysBetween(today, task.dueDate);
  if (daysUntil === null) return null;

  if (daysUntil < 0) {
    return {
      eventKey: `taskOverdue_${taskId}`,
      notification: {
        type: "taskOverdue",
        sowId: task.sowId ?? null,
        breedingId: null,
        taskId,
        healthAssessmentId: null,
        data: { taskTitle: task.title || "", dueDate: task.dueDate },
      },
    };
  }

  const offsetMinutes = normalizeTaskReminderMinutes(Number(settings.taskReminderMinutes));
  const triggerAt = reminderTriggerInstant(
    task.dueDate,
    task.dueTime || "09:00",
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
      data: { taskTitle: task.title || "", days: daysUntil },
    },
  };
};

/** Sow Attention Alerts — one per health assessment flagged "high" or
 *  "medium" risk (Phase 11 — extended from high-only so a Caretaker's
 *  medium-risk assessment also reaches the Owner, matching the Figma spec;
 *  this applies identically to Owner-created assessments too, since the rule
 *  was never caretaker-specific). `data.riskLevel` lets the client render
 *  distinct high/medium copy. */
const evaluateSowAttention = (assessment, assessmentId, settings) => {
  if (!settings.sowAttentionAlerts) return null;
  if (assessment.riskLevel !== "high" && assessment.riskLevel !== "medium") return null;

  return {
    eventKey: `sowAttention_${assessmentId}`,
    notification: {
      type: "sowAttention",
      sowId: assessment.sowId ?? null,
      breedingId: assessment.breedingId ?? null,
      taskId: null,
      healthAssessmentId: assessmentId,
      data: { sowNumber: assessment.sowNumber || "", riskLevel: assessment.riskLevel },
    },
  };
};

// ── Firestore orchestration ─────────────────────────────────────────────────

const serializeNotification = (doc) => {
  const data = doc.data();
  return {
    id: doc.id,
    type: data.type,
    sowId: data.sowId ?? null,
    breedingId: data.breedingId ?? null,
    taskId: data.taskId ?? null,
    healthAssessmentId: data.healthAssessmentId ?? null,
    // Phase 12 — the specific caretakers/{id} relationship/invitation this
    // notification refers to, when it has one (currently only farmInvitation
    // sets it). Lets the client resolve the exact invitation a notification
    // is about, rather than assuming it's whichever one GET /me's own
    // "pick one" logic would return.
    caretakerId: data.caretakerId ?? null,
    data: data.data || {},
    read: Boolean(data.read),
    readAt: toISO(data.readAt),
    createdAt: toISO(data.createdAt),
  };
};

// In-memory, per-process cache of eventKeys already confirmed to exist in
// Firestore. eventKeys are deterministic (built from stable ids, plus the
// current day where relevant — see evaluate*'s callers) and, once a
// notification doc is created, it is NEVER deleted (only marked read/unread —
// see upsertNotification's own comment below), so once we've confirmed an
// eventKey exists it will exist for the rest of this process's lifetime.
//
// This is the fix for the root cause of excessive Firestore reads: without
// it, upsertNotification/upsertMyNotification re-run a live `.get()`
// existence check for EVERY still-eligible event EVERY time generation runs —
// and generation runs both from the proactive scheduler (every 60s, see
// jobs/notificationScheduler.js) and from every on-demand GET
// /api/notifications{,/mine} call. An event that stays eligible for a while
// (e.g. an overdue task, or a farrowing due within the prep window) was being
// re-read on every single tick/request until it resolved, at 1,440 ticks/day,
// across every farm/caretaker — the actual source of the RESOURCE_EXHAUSTED
// quota errors, not the generation queries themselves (each of those already
// runs at most once per farm per tick). With this cache, each eventKey is
// read from Firestore at most once per process lifetime; every later
// generation pass for that same event is a synchronous no-op. Idempotency
// behavior is unchanged — this only skips a read/write that would have been a
// no-op anyway.
const knownEventKeys = new Set();

// Idempotent create: a notification document's id IS its deterministic event
// key, so re-running generation for the same event/day never creates a
// duplicate and — because this only ever writes when the doc does not yet
// exist — never resets an already-read notification back to unread.
const upsertNotification = async (req, eventKey, notification) => {
  if (knownEventKeys.has(eventKey)) return;
  const ref = notificationsCollection().doc(eventKey);
  const existing = await ref.get();
  if (existing.exists) {
    knownEventKeys.add(eventKey);
    return;
  }
  await ref.set({
    eventKey,
    ownerId: req.user.uid,
    farmId: req.farmId,
    ...notification,
    read: false,
    readAt: null,
    createdAt: new Date(),
  });
  knownEventKeys.add(eventKey);
};

// `.where("completed", "==", false)` is a pure read-volume optimization, not
// a behavior change: evaluateFarrowingReminder's very first check is
// `if (breeding.completed) return null`, so a completed breeding could never
// have produced a reminder anyway — this just stops fetching documents that
// were always going to be discarded, every tick, forever (completed/task
// records never become un-completed). Every breeding write path sets
// `completed: false` explicitly (never left undefined), so this equality
// filter can't silently miss a legacy document.
const generateFarrowingReminders = async (req, settings, today) => {
  const snap = await breedingsCollection()
    .where("farmId", "==", req.farmId)
    .where("completed", "==", false)
    .get();
  for (const doc of snap.docs) {
    const data = doc.data();
    if (!inFarm(data, req)) continue;
    const result = evaluateFarrowingReminder(data, doc.id, settings, today);
    if (result) await upsertNotification(req, result.eventKey, result.notification);
  }
};

// Same optimization as generateFarrowingReminders above — evaluateTaskNotification
// also bails immediately on `task.completed`, and every task write path sets
// `completed: false` explicitly.
const generateTaskNotifications = async (req, settings, today, now = Date.now()) => {
  const snap = await tasksCollection()
    .where("farmId", "==", req.farmId)
    .where("completed", "==", false)
    .get();
  for (const doc of snap.docs) {
    const data = doc.data();
    if (!inFarm(data, req)) continue;
    const result = evaluateTaskNotification(data, doc.id, settings, today, now);
    if (result) await upsertNotification(req, result.eventKey, result.notification);
  }
};

// `.where("riskLevel", "in", [...])` — same reasoning as the completed-flag
// filters above: evaluateSowAttention only ever returns non-null for
// "high"/"medium" (calculateAssessmentRisk in utils/assessment.js always sets
// exactly one of "low"/"medium"/"high", never undefined), so a "low" record
// could never have produced an alert. This just stops re-fetching every past
// low-risk assessment on every tick, forever.
const generateSowAttentionAlerts = async (req, settings) => {
  const snap = await healthAssessmentsCollection()
    .where("farmId", "==", req.farmId)
    .where("riskLevel", "in", ["high", "medium"])
    .get();
  for (const doc of snap.docs) {
    const data = doc.data();
    if (!inFarm(data, req)) continue;
    const result = evaluateSowAttention(data, doc.id, settings);
    if (result) await upsertNotification(req, result.eventKey, result.notification);
  }
};

// GET /api/notifications — generates any notifications now due for the
// caller's own farm (lazy/on-demand — no scheduler runs this on its own),
// then returns every notification for that farm/owner, newest first.
//
// Caretaker Activity is intentionally NOT generated here: the Caretaker
// feature itself does not exist yet anywhere in this backend (every
// farm-scoped route is Owner-only — see the Phase 4 checkpoint report), so
// there is no real caretaker activity to report. The preference is read and
// left untouched; it is simply a no-op in Phase 4.
const listNotifications = async (req, res) => {
  try {
    const userSnap = await usersCollection().doc(req.user.uid).get();
    const storedSettings = (userSnap.exists && userSnap.data().notificationSettings) || {};
    const settings = {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...storedSettings,
      taskReminderMinutes: normalizeTaskReminderMinutes(
        storedSettings.taskReminderMinutes ?? DEFAULT_NOTIFICATION_SETTINGS.taskReminderMinutes
      ),
    };

    const today = manilaTodayString();
    await generateFarrowingReminders(req, settings, today);
    await generateTaskNotifications(req, settings, today);
    await generateSowAttentionAlerts(req, settings);

    const snap = await notificationsCollection().where("farmId", "==", req.farmId).get();
    const notifications = snap.docs
      .filter((doc) => inFarm(doc.data(), req))
      .map(serializeNotification)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

    const unreadCount = notifications.filter((n) => !n.read).length;

    res.json({ success: true, notifications, unreadCount });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to load notifications." });
  }
};

// POST /api/notifications/:id/read — farm-scoped, matches
// taskController.js's updateTask ownership check.
const markNotificationRead = async (req, res) => {
  try {
    const ref = notificationsCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Notification not found." });
    }

    if (!snap.data().read) {
      await ref.update({ read: true, readAt: new Date() });
    }

    const saved = await ref.get();
    res.json({ success: true, notification: serializeNotification(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to update notification." });
  }
};

// POST /api/notifications/read-all — marks every unread notification in the
// caller's active farm as read. Batched the same way
// backend/src/utils/farmContext.js's backfillOwnerRecords batches writes.
const markAllNotificationsRead = async (req, res) => {
  try {
    const snap = await notificationsCollection().where("farmId", "==", req.farmId).get();
    const unread = snap.docs.filter((doc) => inFarm(doc.data(), req) && !doc.data().read);

    const now = new Date();
    let batch = db.batch();
    let pending = 0;
    for (const doc of unread) {
      batch.update(doc.ref, { read: true, readAt: now });
      pending += 1;
      if (pending >= 400) {
        await batch.commit();
        batch = db.batch();
        pending = 0;
      }
    }
    if (pending > 0) await batch.commit();

    res.json({ success: true, updated: unread.length });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to mark notifications as read." });
  }
};

// ── Phase 10 — Caretaker notifications ──────────────────────────────────────
//
// Independent, parallel path alongside the Owner functions above — nothing
// above this line is modified. Same lazy/on-demand generation pattern
// (GET /api/notifications/mine both generates and returns), but scoped to the
// caller's own assigned sows / Phase 5 task visibility rule instead of an
// entire farm, and stored as separate documents (a distinct `my*` eventKey
// namespace, keyed by `caretakerId` instead of `ownerId`) so a Caretaker and
// their Owner each have independent read state for the same underlying
// event. Identity is always resolved from the caller's verified Firebase
// uid — never a client-supplied caretakerId/farmId/ownerId.

// Resolves the CALLER's own active caretaker relationship — never from a
// client-supplied id, and never via `resolveFarm` (Owner-only, doesn't run
// before the `/mine` routes). Duplicated per the existing per-controller
// convention (see taskController.js/sowController.js/
// healthAssessmentController.js/caretakerController.js's identical helper).
const findMyActiveCaretaker = async (req) => {
  const snap = await caretakersCollection()
    .where("caretakerUid", "==", req.user.uid)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return doc.data().status === "active" ? doc : null;
};

// ── Phase 12 — pending-invitation notification access ──────────────────────
// Independent of findMyActiveCaretaker above (which stays untouched and
// keeps driving the reminder-generation pipeline below): a pending Caretaker
// has no active relationship, so findMyActiveCaretaker alone cannot be used
// to decide whether they may read their own farmInvitation notification(s).

const normalizeEmail = (email) => (typeof email === "string" ? email.trim().toLowerCase() : "");

// Pure: given every caretaker doc that could plausibly belong to the caller
// (plain {id, status, caretakerUid, email} objects — the union of a
// caretakerUid match and an email match, as findMyCaretakerDocs below
// fetches), returns the ids of every relationship that grants the caller
// notification access. A declined relationship never grants access; a doc
// already linked to a DIFFERENT uid never does either, even if its email
// happens to match (defence in depth against a stale/reassigned email).
// Exported for unit tests.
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
// linked (caretakerUid == uid), plus any not-yet-linked doc matching the
// caller's own profile email — so a pending invitation's notification is
// readable even before GET /api/caretakers/me (or the id-scoped GET /me/:id)
// has performed its own linking. Never used by the reminder-generation
// pipeline above, only by the read/mark-read endpoints below.
const findMyCaretakerDocs = async (req) => {
  const uid = req.user.uid;
  const email = normalizeEmail(req.userProfile?.email);
  const [linkedSnap, byEmailSnap] = await Promise.all([
    caretakersCollection().where("caretakerUid", "==", uid).get(),
    email ? caretakersCollection().where("email", "==", email).get() : Promise.resolve({ docs: [] }),
  ]);
  const toCandidate = (doc) => ({
    id: doc.id,
    status: doc.data().status,
    caretakerUid: doc.data().caretakerUid,
    email: doc.data().email,
  });
  const candidates = [...linkedSnap.docs.map(toCandidate), ...byEmailSnap.docs.map(toCandidate)];
  return myCaretakerIds(candidates, uid, email);
};

// The exact same visibility rule as taskController.js's
// isTaskVisibleToCaretaker, duplicated per this project's per-controller
// convention rather than imported across controllers.
const isTaskVisibleToCaretaker = (taskData, caretakerId, sowIsMine) =>
  Boolean(taskData) &&
  (taskData.assignedTo === caretakerId || (Boolean(taskData.sowId) && sowIsMine));

/** Farrowing Reminder — same rule as evaluateFarrowingReminder, plus: the
 *  breeding's sow must be assigned to this caretaker. Exported for unit
 *  testing without a Firestore connection. */
const evaluateMyFarrowingReminder = (
  breeding,
  breedingId,
  settings,
  today,
  caretakerId,
  sowIsMine
) => {
  if (!sowIsMine) return null;
  if (!settings.farrowingReminders) return null;
  if (breeding.completed) return null;
  if (breeding.pregnancyStatus !== "confirmed") return null;
  if (!breeding.expectedFarrowingDate) return null;

  const prepDays = Number(settings.farrowingPrepDays) || 7;
  const daysUntil = daysBetween(today, breeding.expectedFarrowingDate);
  if (daysUntil === null || daysUntil < 0 || daysUntil > prepDays) return null;

  return {
    eventKey: `myFarrowingReminder_${caretakerId}_${breedingId}`,
    notification: {
      type: "farrowingReminder",
      sowId: breeding.sowId ?? null,
      breedingId,
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: breeding.sowNumber || "", days: daysUntil },
    },
  };
};

/** Task Reminder — same rule as evaluateTaskNotification's reminder branch
 *  (Phase 4G: `taskReminderMinutes`-based exact-time trigger, not the old
 *  `taskReminderDays` window), plus: the task must be visible to this
 *  caretaker (Phase 5 rule). A separate function from Task Overdue per the
 *  approved plan (Owner combines both in one function; the Caretaker path
 *  keeps them distinct) — `daysUntil < 0` still excludes an already-overdue
 *  task exactly as before, so Task Overdue (evaluateMyTaskOverdue) remains
 *  solely responsible for that case. */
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
    task.dueTime || "09:00",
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
      data: { taskTitle: task.title || "", days: daysUntil },
    },
  };
};

/** Task Overdue — same rule as evaluateTaskNotification's overdue branch,
 *  plus: the task must be visible to this caretaker (Phase 5 rule). */
const evaluateMyTaskOverdue = (task, taskId, settings, today, caretakerId, visible) => {
  if (!visible) return null;
  if (!settings.taskReminders) return null;
  if (task.completed) return null;
  if (!task.dueDate) return null;

  const daysUntil = daysBetween(today, task.dueDate);
  if (daysUntil === null || daysUntil >= 0) return null;

  return {
    eventKey: `myTaskOverdue_${caretakerId}_${taskId}`,
    notification: {
      type: "taskOverdue",
      sowId: task.sowId ?? null,
      breedingId: null,
      taskId,
      healthAssessmentId: null,
      data: { taskTitle: task.title || "", dueDate: task.dueDate },
    },
  };
};

/** Sow Attention — same rule as evaluateSowAttention, plus: the assessed sow
 *  must be assigned to this caretaker. Reuses the risk level already stored
 *  on the assessment (computed once, by calculateAssessmentRisk, at
 *  create/update time) — no risk logic is duplicated here. */
const evaluateMySowAttention = (assessment, assessmentId, settings, caretakerId, sowIsMine) => {
  if (!sowIsMine) return null;
  if (!settings.sowAttentionAlerts) return null;
  if (assessment.riskLevel !== "high") return null;

  return {
    eventKey: `mySowAttention_${caretakerId}_${assessmentId}`,
    notification: {
      type: "sowAttention",
      sowId: assessment.sowId ?? null,
      breedingId: assessment.breedingId ?? null,
      taskId: null,
      healthAssessmentId: assessmentId,
      data: { sowNumber: assessment.sowNumber || "" },
    },
  };
};

// Idempotent create for a Caretaker's own notification — same eventKey-as-
// doc-id idempotency as upsertNotification above (including the same
// `knownEventKeys` cache, since the two namespaces' eventKeys never collide —
// see the comment on their respective callers), but keyed by `caretakerId`
// instead of `ownerId` so it can never collide with (or be matched by a
// query for) an Owner's own notification for the same underlying event.
const upsertMyNotification = async (caretakerId, farmId, eventKey, notification) => {
  if (knownEventKeys.has(eventKey)) return;
  const ref = notificationsCollection().doc(eventKey);
  const existing = await ref.get();
  if (existing.exists) {
    knownEventKeys.add(eventKey);
    return;
  }
  await ref.set({
    eventKey,
    caretakerId,
    farmId,
    ...notification,
    read: false,
    readAt: null,
    createdAt: new Date(),
  });
  knownEventKeys.add(eventKey);
};

// `breedingDocs` (a `snap.docs` array) is optional — when the caller has
// already fetched this farm's breedings (the scheduler, once per farm per
// tick — see notificationScheduler.js), pass it in to avoid re-querying the
// same farm once per caretaker. Omitted (undefined), this queries Firestore
// itself exactly as before — the on-demand GET /api/notifications/mine path
// is unaffected either way.
const generateMyFarrowingReminders = async (caretaker, settings, today, assignedSowIds, breedingDocs) => {
  const docs =
    breedingDocs ??
    (
      await breedingsCollection()
        .where("farmId", "==", caretaker.farmId)
        .where("completed", "==", false)
        .get()
    ).docs;
  for (const doc of docs) {
    const data = doc.data();
    const sowIsMine = Boolean(data.sowId) && assignedSowIds.has(data.sowId);
    const result = evaluateMyFarrowingReminder(
      data,
      doc.id,
      settings,
      today,
      caretaker.id,
      sowIsMine
    );
    if (result) {
      await upsertMyNotification(caretaker.id, caretaker.farmId, result.eventKey, result.notification);
    }
  }
};

// `taskDocs` is optional — same pre-fetched-snapshot pattern as
// generateMyFarrowingReminders above (see its comment).
const generateMyTaskNotifications = async (
  caretaker,
  settings,
  today,
  assignedSowIds,
  now = Date.now(),
  taskDocs
) => {
  const docs =
    taskDocs ??
    (
      await tasksCollection()
        .where("farmId", "==", caretaker.farmId)
        .where("completed", "==", false)
        .get()
    ).docs;
  for (const doc of docs) {
    const data = doc.data();
    const visible = isTaskVisibleToCaretaker(
      data,
      caretaker.id,
      Boolean(data.sowId) && assignedSowIds.has(data.sowId)
    );
    const reminder = evaluateMyTaskReminder(data, doc.id, settings, today, caretaker.id, visible, now);
    if (reminder) {
      await upsertMyNotification(caretaker.id, caretaker.farmId, reminder.eventKey, reminder.notification);
    }
    const overdue = evaluateMyTaskOverdue(data, doc.id, settings, today, caretaker.id, visible);
    if (overdue) {
      await upsertMyNotification(caretaker.id, caretaker.farmId, overdue.eventKey, overdue.notification);
    }
  }
};

// `healthAssessmentDocs` is optional — same pre-fetched-snapshot pattern as
// generateMyFarrowingReminders above (see its comment).
const generateMySowAttentionAlerts = async (caretaker, settings, assignedSowIds, healthAssessmentDocs) => {
  const docs =
    healthAssessmentDocs ??
    (
      await healthAssessmentsCollection()
        .where("farmId", "==", caretaker.farmId)
        .where("riskLevel", "in", ["high", "medium"])
        .get()
    ).docs;
  for (const doc of docs) {
    const data = doc.data();
    const sowIsMine = Boolean(data.sowId) && assignedSowIds.has(data.sowId);
    const result = evaluateMySowAttention(data, doc.id, settings, caretaker.id, sowIsMine);
    if (result) {
      await upsertMyNotification(caretaker.id, caretaker.farmId, result.eventKey, result.notification);
    }
  }
};

// GET /api/notifications/mine — Caretaker-only self-service. Generates any
// notifications now due for the caller's own assigned sows / visible tasks
// (same lazy/on-demand pattern as GET /api/notifications) when the caller has
// a genuinely active relationship, then returns EVERY notification belonging
// to any of the caller's own caretaker relationships (active or pending —
// Phase 12), newest first. A pending-only Caretaker (no active relationship
// anywhere) still gets a 200 here with just their own farmInvitation
// notification(s) — reminder/task/sowAttention generation simply does not
// run for them, since there is no active farm to generate against.
const getMyNotifications = async (req, res) => {
  try {
    const myIds = await findMyCaretakerDocs(req);
    if (myIds.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No caretaker relationship found for this account.",
      });
    }

    // Reminder-style generation is unchanged: only a genuinely active
    // relationship (if any) ever produces farrowing/task/sowAttention
    // notifications — a pending invitation never does.
    const caretakerDoc = await findMyActiveCaretaker(req);
    if (caretakerDoc) {
      const caretaker = { id: caretakerDoc.id, farmId: caretakerDoc.data().farmId };

      const userSnap = await usersCollection().doc(req.user.uid).get();
      const storedSettings = (userSnap.exists && userSnap.data().notificationSettings) || {};
      const settings = {
        ...DEFAULT_NOTIFICATION_SETTINGS,
        ...storedSettings,
        taskReminderMinutes: normalizeTaskReminderMinutes(
          storedSettings.taskReminderMinutes ?? DEFAULT_NOTIFICATION_SETTINGS.taskReminderMinutes
        ),
      };

      const sowsSnap = await sowsCollection().where("farmId", "==", caretaker.farmId).get();
      const assignedSowIds = new Set(
        sowsSnap.docs
          .filter((d) => d.data().assignedTo === caretaker.id)
          .map((d) => d.id)
      );

      const today = manilaTodayString();
      await generateMyFarrowingReminders(caretaker, settings, today, assignedSowIds);
      await generateMyTaskNotifications(caretaker, settings, today, assignedSowIds);
      await generateMySowAttentionAlerts(caretaker, settings, assignedSowIds);
    }

    // Firestore's "in" operator caps at 30 values — comfortably above any
    // real caretaker's relationship count.
    const snap = await notificationsCollection()
      .where("caretakerId", "in", myIds.slice(0, 30))
      .get();
    const notifications = snap.docs
      .map(serializeNotification)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

    const unreadCount = notifications.filter((n) => !n.read).length;

    res.json({ success: true, notifications, unreadCount });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to load notifications." });
  }
};

// POST /api/notifications/mine/:id/read — Caretaker-only self-service. Scoped
// to any of the caller's own relationships (Phase 12), not just an active
// one, so a pending Caretaker can mark their own farmInvitation notification
// read.
const markMyNotificationRead = async (req, res) => {
  try {
    const myIds = await findMyCaretakerDocs(req);
    if (myIds.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No caretaker relationship found for this account.",
      });
    }

    const ref = notificationsCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !myIds.includes(snap.data().caretakerId)) {
      return res.status(404).json({ success: false, message: "Notification not found." });
    }

    if (!snap.data().read) {
      await ref.update({ read: true, readAt: new Date() });
    }

    const saved = await ref.get();
    res.json({ success: true, notification: serializeNotification(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to update notification." });
  }
};

// POST /api/notifications/mine/read-all — Caretaker-only self-service. Scoped
// to any of the caller's own relationships (Phase 12), same as above.
const markAllMyNotificationsRead = async (req, res) => {
  try {
    const myIds = await findMyCaretakerDocs(req);
    if (myIds.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No caretaker relationship found for this account.",
      });
    }

    const snap = await notificationsCollection()
      .where("caretakerId", "in", myIds.slice(0, 30))
      .get();
    const unread = snap.docs.filter((doc) => !doc.data().read);

    const now = new Date();
    let batch = db.batch();
    let pending = 0;
    for (const doc of unread) {
      batch.update(doc.ref, { read: true, readAt: now });
      pending += 1;
      if (pending >= 400) {
        await batch.commit();
        batch = db.batch();
        pending = 0;
      }
    }
    if (pending > 0) await batch.commit();

    res.json({ success: true, updated: unread.length });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to mark notifications as read." });
  }
};

module.exports = {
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
  // Exported for reuse by the proactive scheduler (backend/src/jobs/
  // notificationScheduler.js) — the SAME generation path GET /api/notifications
  // and GET /api/notifications/mine use, so a scheduler tick and an on-demand
  // poll can never create duplicates (both go through the same idempotent
  // upsertNotification/upsertMyNotification, keyed by eventKey).
  generateFarrowingReminders,
  generateTaskNotifications,
  generateSowAttentionAlerts,
  generateMyFarrowingReminders,
  generateMyTaskNotifications,
  generateMySowAttentionAlerts,
};
