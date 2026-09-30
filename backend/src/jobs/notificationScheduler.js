const { db } = require("../config/firebase");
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
} = require("../controllers/notificationController");

// Phase 4G — proactive scheduler. Task Reminder now supports minute/hour
// offsets (taskReminderMinutes), which the old lazy/on-demand-only model
// (generate only when a client happens to call GET /api/notifications or
// /mine) cannot reliably deliver: those endpoints are only hit on app open or
// farm switch, an eligibility window far wider than a 15-60 minute offset.
//
// This runs the EXACT SAME generation functions the on-demand endpoints call
// — no separate/duplicate notification logic — just triggered by a timer
// instead of a request, for every Owner/Caretaker account instead of only
// the one making the request. Idempotency is untouched: both paths write
// through upsertNotification/upsertMyNotification, keyed by eventKey, so
// whichever of (scheduler tick, on-demand poll) reaches an event first wins
// and the other is a no-op — see notificationController.js.
//
// No new infrastructure: this is a plain in-process `setInterval` inside the
// same long-running `node server.js` process that already holds the Firebase
// Admin credentials — no new hosting, dependency, endpoint, or secret. It
// only runs while the backend process itself is up, same as everything else
// in this project today (see docs/.txt — Push Notifications remain deferred,
// there is no cloud deployment yet).

const TICK_INTERVAL_MS = 60_000; // 1 minute — see the Phase 4G report for why.

const settingsFor = async (uid) => {
  const snap = await db.collection("users").doc(uid).get();
  const stored = (snap.exists && snap.data().notificationSettings) || {};
  return {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...stored,
    // Requirement 20 — an account with the now-removed "1 day before" (1440)
    // still stored falls back to the new default (15) at read time.
    taskReminderMinutes: normalizeTaskReminderMinutes(
      stored.taskReminderMinutes ?? DEFAULT_NOTIFICATION_SETTINGS.taskReminderMinutes
    ),
  };
};

// Every non-archived farm, one generation pass per owner — an Owner's
// `X-Farm-Id` header lets them operate on any farm they own, not just their
// currently-selected one, so this must not rely on `users/{uid}.farmId`
// (their last-selected farm only) and must iterate every farm directly.
const runOwnerGeneration = async (today, now) => {
  const farmsSnap = await db.collection("farms").get();
  for (const farmDoc of farmsSnap.docs) {
    const farm = farmDoc.data();
    if (farm.status === "archived") continue;
    if (!farm.ownerId) continue;

    const ctx = { farmId: farmDoc.id, user: { uid: farm.ownerId } };
    const settings = await settingsFor(farm.ownerId);

    await generateFarrowingReminders(ctx, settings, today);
    await generateTaskNotifications(ctx, settings, today, now);
    await generateSowAttentionAlerts(ctx, settings);
  }
};

// Every active caretaker relationship — mirrors getMyNotifications'
// assignedSowIds resolution exactly (sows on the caretaker's farm whose
// assignedTo is this caretaker).
//
// Grouped by farmId so each farm's sows/breedings/tasks/healthAssessments are
// fetched ONCE per tick, not once per caretaker on that farm — the
// generateMy* functions accept the already-fetched docs (see
// notificationController.js), so a farm with N active caretakers now costs
// the same 4 farm-scoped queries as a farm with 1, instead of N times as
// many. No generation/eligibility/idempotency logic is duplicated here.
const runCaretakerGeneration = async (today, now) => {
  const caretakersSnap = await db
    .collection("caretakers")
    .where("status", "==", "active")
    .get();

  const caretakersByFarm = new Map();
  for (const doc of caretakersSnap.docs) {
    const data = doc.data();
    if (!data.caretakerUid || !data.farmId) continue;
    const caretaker = { id: doc.id, farmId: data.farmId, caretakerUid: data.caretakerUid };
    const list = caretakersByFarm.get(data.farmId) || [];
    list.push(caretaker);
    caretakersByFarm.set(data.farmId, list);
  }

  for (const [farmId, caretakers] of caretakersByFarm) {
    const sowsSnap = await db.collection("sows").where("farmId", "==", farmId).get();
    // completed/riskLevel pre-filters: pure read-volume optimizations, not
    // behavior changes — see the matching comments on generateFarrowingReminders/
    // generateTaskNotifications/generateSowAttentionAlerts in
    // notificationController.js for why these are safe supersets of what the
    // evaluate* functions would have accepted anyway.
    const breedingsSnap = await db
      .collection("breedings")
      .where("farmId", "==", farmId)
      .where("completed", "==", false)
      .get();
    const tasksSnap = await db
      .collection("tasks")
      .where("farmId", "==", farmId)
      .where("completed", "==", false)
      .get();
    const healthAssessmentsSnap = await db
      .collection("healthAssessments")
      .where("farmId", "==", farmId)
      .where("riskLevel", "in", ["high", "medium"])
      .get();

    for (const caretaker of caretakers) {
      const settings = await settingsFor(caretaker.caretakerUid);
      // Filtered per caretaker from the farm's own sows, exactly as before —
      // each caretaker still only ever sees events tied to their own
      // assignedSowIds/visibility, never another caretaker's.
      const assignedSowIds = new Set(
        sowsSnap.docs
          .filter((d) => d.data().assignedTo === caretaker.id)
          .map((d) => d.id)
      );

      await generateMyFarrowingReminders(
        caretaker,
        settings,
        today,
        assignedSowIds,
        breedingsSnap.docs
      );
      await generateMyTaskNotifications(
        caretaker,
        settings,
        today,
        assignedSowIds,
        now,
        tasksSnap.docs
      );
      await generateMySowAttentionAlerts(
        caretaker,
        settings,
        assignedSowIds,
        healthAssessmentsSnap.docs
      );
    }
  }
};

// Firestore's gRPC status code for RESOURCE_EXHAUSTED (quota exceeded) — see
// https://googleapis.dev/nodejs/firestore/latest/globals.html#GrpcStatus.
const FIRESTORE_RESOURCE_EXHAUSTED = 8;
const isQuotaExhausted = (error) => Boolean(error) && error.code === FIRESTORE_RESOURCE_EXHAUSTED;

// How long to skip ticks after a quota-exhaustion is detected, before trying
// again. This does not retry the failed operation — it's the existing 60s
// `setInterval` (below) that keeps firing regardless; this just makes most of
// those firings a no-op while quota is known to be unavailable, instead of
// re-attempting (and re-logging the full failure for) every single one. Once
// this window passes, the very next tick runs completely normally — if
// Firestore has recovered, generation proceeds as usual; if not, this warning
// fires once more and the cooldown re-arms. Deliberately a flat window, not
// exponential backoff — quota exhaustion is an all-or-nothing daily condition
// here, not a transient rate limit that benefits from escalating delays.
const QUOTA_COOLDOWN_MS = 5 * 60_000; // 5 minutes

// 0 means "not in cooldown". Set to a future timestamp once quota exhaustion
// is detected; cleared implicitly once `Date.now()` passes it.
let quotaCooldownUntil = 0;

const runTick = async () => {
  if (Date.now() < quotaCooldownUntil) {
    // Quota was exhausted last time we checked and the cooldown hasn't
    // elapsed yet — skip this tick entirely (no Firestore calls, no log
    // spam). The scheduler keeps ticking every 60s the whole time; this is
    // the only thing standing between that and hammering an already-known-
    // exhausted quota every minute.
    return;
  }

  const today = manilaTodayString();
  const now = Date.now();
  try {
    await runOwnerGeneration(today, now);
    await runCaretakerGeneration(today, now);
  } catch (error) {
    if (isQuotaExhausted(error)) {
      quotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
      console.warn(
        `Firestore quota exhausted. Notification scheduler paused temporarily (retrying in ${
          QUOTA_COOLDOWN_MS / 60_000
        } min).`
      );
      return;
    }
    // Best-effort — one failed tick (e.g. a transient Firestore error) must
    // never crash the server; the next tick a minute later retries from
    // scratch, and idempotency means nothing is lost or duplicated either way.
    console.error("notificationScheduler tick failed:", error);
  }
};

// Called once from server.js at boot. Returns the interval handle so it can
// be cleared (used by tests — never called in normal operation).
//
// Guarded against being started twice in the same process: `server.js` only
// calls this once today, but a second accidental call (e.g. a future require
// that re-executes this module's caller) would otherwise create a second
// `setInterval`, silently doubling every read this job makes. This does not
// protect against separate OS processes (e.g. two `node server.js` instances,
// or a dev tool that doesn't fully kill the old process before restarting) —
// that's an environment/process-management concern, not something in-process
// code can detect or prevent.
let schedulerHandle = null;
const startNotificationScheduler = () => {
  if (schedulerHandle) return schedulerHandle;
  schedulerHandle = setInterval(runTick, TICK_INTERVAL_MS);
  return schedulerHandle;
};

module.exports = { startNotificationScheduler, runTick };
