const { db } = require("../config/firebase");

const NOTIFICATIONS = "notifications";

const notificationsCollection = () => db.collection(NOTIFICATIONS);
const breedingsCollection = () => db.collection("breedings");
const tasksCollection = () => db.collection("tasks");
const healthAssessmentsCollection = () => db.collection("healthAssessments");
const usersCollection = () => db.collection("users");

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
};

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

/** Task Reminders / Task Overdue — one per active task: an "upcoming" reminder
 *  while its due date is within `taskReminderDays`, or an "overdue" one once
 *  it has passed — both gated by the single `taskReminders` toggle (Phase 2
 *  has no separate overdue-only preference). */
const evaluateTaskNotification = (task, taskId, settings, today) => {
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

  const reminderDays = Number(settings.taskReminderDays) || 1;
  if (daysUntil > reminderDays) return null;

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

/** Sow Attention Alerts — one per health assessment flagged "high" risk. */
const evaluateSowAttention = (assessment, assessmentId, settings) => {
  if (!settings.sowAttentionAlerts) return null;
  if (assessment.riskLevel !== "high") return null;

  return {
    eventKey: `sowAttention_${assessmentId}`,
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
    data: data.data || {},
    read: Boolean(data.read),
    readAt: toISO(data.readAt),
    createdAt: toISO(data.createdAt),
  };
};

// Idempotent create: a notification document's id IS its deterministic event
// key, so re-running generation for the same event/day never creates a
// duplicate and — because this only ever writes when the doc does not yet
// exist — never resets an already-read notification back to unread.
const upsertNotification = async (req, eventKey, notification) => {
  const ref = notificationsCollection().doc(eventKey);
  const existing = await ref.get();
  if (existing.exists) return;
  await ref.set({
    eventKey,
    ownerId: req.user.uid,
    farmId: req.farmId,
    ...notification,
    read: false,
    readAt: null,
    createdAt: new Date(),
  });
};

const generateFarrowingReminders = async (req, settings, today) => {
  const snap = await breedingsCollection().where("farmId", "==", req.farmId).get();
  for (const doc of snap.docs) {
    const data = doc.data();
    if (!inFarm(data, req)) continue;
    const result = evaluateFarrowingReminder(data, doc.id, settings, today);
    if (result) await upsertNotification(req, result.eventKey, result.notification);
  }
};

const generateTaskNotifications = async (req, settings, today) => {
  const snap = await tasksCollection().where("farmId", "==", req.farmId).get();
  for (const doc of snap.docs) {
    const data = doc.data();
    if (!inFarm(data, req)) continue;
    const result = evaluateTaskNotification(data, doc.id, settings, today);
    if (result) await upsertNotification(req, result.eventKey, result.notification);
  }
};

const generateSowAttentionAlerts = async (req, settings) => {
  const snap = await healthAssessmentsCollection().where("farmId", "==", req.farmId).get();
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
    const settings = {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...((userSnap.exists && userSnap.data().notificationSettings) || {}),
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
    console.error(error);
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
    console.error(error);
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
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to mark notifications as read." });
  }
};

module.exports = {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  // Exported for unit tests only (backend/test/notificationController.test.js).
  evaluateFarrowingReminder,
  evaluateTaskNotification,
  evaluateSowAttention,
  daysBetween,
  manilaTodayString,
  inFarm,
};
