const { pool } = require("../config/postgres");
const {
  findMyActiveCaretaker,
  isTaskVisibleToCaretaker: sharedIsTaskVisibleToCaretaker,
} = require("../utils/caretakerAccess");
const {
  HEALTH_ASSESSMENT_ACTION,
  HEALTH_MONITORING_CATEGORY,
  isHealthAssessmentTask,
  validateHealthAssessmentTask,
} = require("../utils/healthAssessmentTasks");
const { recordHealthActivity } = require("../utils/healthActivity");
const { sowAssessableStage, NOT_ASSESSABLE_MESSAGE } = require("../utils/assessmentStage");
const {
  VACCINATION_RECORD_ACTION,
  VACCINATION_CATEGORY,
  isVaccinationRecordTask,
  validateVaccinationRecordTask,
  vaccinationRecordTaskEditError,
  loadLinkableRecord,
  summarizeRecord,
} = require("../utils/vaccinationRecordTasks");
const vaccinationRecords = require("./vaccinationRecordController");
const vaccinationRules = require("../utils/vaccinationRules");
const {
  HEAT_CHECK_ACTION,
  HEAT_CHECK_CATEGORY,
  NOT_WAITING_MESSAGE,
  DUPLICATE_MESSAGE,
  openHeatCheckTaskOf,
  isHeatCheckTask,
  validateHeatCheckTask,
  waitingBreedingOf,
  removeTaskChecks,
} = require("../utils/heatCheckTasks");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const CATEGORIES = [
  "general",
  "feeding",
  "cleaning",
  "health-monitoring",
  "farrowing",
  "assisted-farrowing",
  // Vaccination, Medication & Practice — always a task for one planned
  // record (tasks.action = 'vaccination_record'); Owner-created only.
  "vaccination",
  // Heat Check — completed by recording a heat check for the sow
  // (tasks.action = 'heat_check').
  "heat-check",
];

const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

// Columns selected on every read — DATE columns are cast to text so they
// always come back as plain "YYYY-MM-DD" strings, independent of
// node-postgres's DATE type parsing. due_time is already TEXT (HH:mm), per
// the approved schema's decision to keep it that way. completed_at is
// TIMESTAMPTZ (not DATE — see neon-schema.sql's comment on that column) and
// is deliberately NOT cast to text here, so node-postgres returns a real JS
// Date that serializeTask below runs through the same toISO() used for
// created_at/updated_at, giving a full-precision ISO string every
// completed-task/history list sorts by.
const SELECT_COLUMNS = `id, farm_id, owner_id, sow_id, assigned_to, created_by, completed_by,
  title, description, category, due_date::text AS due_date, due_time, completed,
  completed_at, completion_notes, created_at, updated_at, action, vaccination_record_id`;

// Runs `fn(client)` inside BEGIN/COMMIT, rolling back and rethrowing on any
// failure — same helper as breedingController.js. Used where a task change
// and a health-assessment change must land together (Health Assessment task
// Undo), so they can never be left half-applied.
const withTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

/** The sow's current caretaker assignment (sows.assigned_to), or null. */
const sowAssignedTo = async (sowId) => {
  if (!sowId) return null;
  const { rows } = await pool.query(`SELECT assigned_to FROM sows WHERE id = $1`, [sowId]);
  return rows[0]?.assigned_to ?? null;
};

// A row belongs to the request's active farm.
const inFarm = (row, req) =>
  row && row.farm_id === req.farmId && row.owner_id === req.user.uid;

// Pure: decides WHOSE identity to resolve for "Completed by" — never
// `assignedTo`. `completedBy` is always the caller's own verified uid at the
// moment they completed it (set only by completeMyTask); Owner's own
// completeTask leaves it null, so a null `completed_by` on a completed task
// means the Owner completed it via their own route, and the Owner's identity
// is `owner_id` (also always a verified uid, never client-supplied). Returns
// null for a not-yet-completed task. Exported for unit testing.
const resolveCompletedByIdentity = (row) => {
  if (!row || !row.completed) return null;
  // The Owner's own uid in completed_by is still the Owner (e.g. a Health
  // Assessment task the Owner completed through "Do Assessment").
  if (row.completed_by && row.completed_by !== row.owner_id) {
    return { uid: row.completed_by, role: "caretaker" };
  }
  return { uid: row.owner_id, role: "owner" };
};

// Pure: decides WHO created the task — never inferred from `assignedTo` (an
// Owner may reassign a Caretaker's own task, so the assignee is not proof of
// authorship). `created_by` is always a verified uid set once at creation:
// the Owner's own uid via createTask, or the Caretaker's own uid via
// createMyTask. A null `created_by` predates the column — every such task was
// Owner-created. Exported for unit testing.
const resolveCreatedByIdentity = (row) => {
  if (!row) return null;
  if (!row.created_by || row.created_by === row.owner_id) return { uid: row.owner_id, role: "owner" };
  return { uid: row.created_by, role: "caretaker" };
};

// Pure: whether `callerUid` is allowed to reopen this task — only the actual
// completer (resolveCompletedByIdentity, never a proxy via assignedTo/role)
// may reopen it. A not-yet-completed task has no completer to check against
// and is treated as reopenable. Exported for unit testing.
const canReopenTask = (row, callerUid) => {
  const completedBy = resolveCompletedByIdentity(row);
  return !completedBy || completedBy.uid === callerUid;
};

// Resolves a Firebase uid to a display name via PostgreSQL's users table —
// requirement: completedByName/completedByRole are resolved from PostgreSQL
// where this controller does so. `cache` is a plain Map the caller shares
// across one request/list so the same uid is only ever read once.
const resolveUserName = async (uid, cache) => {
  if (!uid) return null;
  if (cache.has(uid)) return cache.get(uid);
  const { rows } = await pool.query(`SELECT display_name, email FROM users WHERE uid = $1`, [uid]);
  const name = rows[0]?.display_name || rows[0]?.email || null;
  cache.set(uid, name);
  return name;
};

// Shape returned to clients — matches the Task type used by the Sow2Track Web
// UI (web/src/lib/types.ts). `nameCache` is an optional Map shared by the
// caller across a whole list response to avoid a repeat users read per task
// for the same completer/owner.
const serializeTask = async (row, nameCache = new Map()) => {
  const completed = Boolean(row.completed);
  const identity = resolveCompletedByIdentity(row);
  const completedByName = identity ? await resolveUserName(identity.uid, nameCache) : null;
  // Derived (not stored) like completedByName — only a Caretaker creator's
  // name is looked up; an Owner-created task needs no extra users read.
  const creator = resolveCreatedByIdentity(row);
  const createdByName =
    creator?.role === "caretaker" ? await resolveUserName(creator.uid, nameCache) : null;

  return {
    id: row.id,
    title: row.title || "",
    description: row.description || "",
    category: row.category || "general",
    sowId: row.sow_id ?? null,
    dueDate: row.due_date,
    dueTime: row.due_time || "09:00",
    completed,
    completedAt: toISO(row.completed_at),
    completionNotes: row.completion_notes ?? null,
    completedBy: row.completed_by ?? null,
    completedByName,
    completedByRole: identity?.role ?? null,
    createdBy: row.created_by ?? null,
    createdByName,
    createdByRole: creator?.role ?? null,
    farmId: row.farm_id ?? null,
    ownerId: row.owner_id,
    assignedTo: row.assigned_to ?? null,
    createdAt: toISO(row.created_at),
    // 'health_assessment' for a Health Assessment task (completed by
    // submitting the sow's Health Risk Assessment), 'vaccination_record' for a
    // task done by giving its planned vaccine/medication/practice, null for
    // every other task.
    action: row.action ?? null,
    // The plan a 'vaccination_record' task is for (summary for its chip).
    vaccinationRecordId: row.vaccination_record_id ?? null,
    vaccinationRecord: row.vaccination_record_id
      ? await resolveRecordSummary(row.vaccination_record_id, nameCache)
      : null,
  };
};

// The plan summary shown on a 'vaccination_record' task — shares the
// caller's per-list cache (keyed apart from user names).
const resolveRecordSummary = async (recordId, cache) => {
  const key = `vax:${recordId}`;
  if (cache.has(key)) return cache.get(key);
  const summary = summarizeRecord(await loadLinkableRecord(pool, recordId));
  cache.set(key, summary);
  return summary;
};

const OWNER_ONLY_PLAN_TASK =
  "Only the farm owner can make a task for a planned vaccine, medicine or practice.";

// An error carrying an HTTP status, thrown out of a transaction.
const httpError = (status, message) => Object.assign(new Error(message), { httpStatus: status });
const sendHttpError = (res, error) =>
  res.status(error.httpStatus).json({ success: false, message: error.message });

// Confirm a sowId belongs to the same farm before attaching it to a task.
// sows are already PostgreSQL (sowController.js).
const assertSowInFarm = async (sowId, req) => {
  const { rows } = await pool.query(`SELECT farm_id, owner_id FROM sows WHERE id = $1`, [sowId]);
  const row = rows[0];
  return Boolean(row) && row.farm_id === req.farmId && row.owner_id === req.user.uid;
};

// Pure: true when a caretaker row belongs to the request's farm AND is
// active — a merely-invited (pending) or no-longer-a-caretaker (declined)
// relationship must never be allowed to receive a task assignment. Exported
// for unit tests.
const isCaretakerAssignable = (row, req) =>
  Boolean(row) && row.farm_id === req.farmId && row.owner_id === req.user.uid && row.status === "active";

// Confirm a caretaker relationship (by its caretakers row id) belongs to the
// same farm AND is active before assigning a task to it. caretakers are
// already PostgreSQL (caretakerController.js).
const assertCaretakerInFarm = async (caretakerId, req) => {
  const { rows } = await pool.query(`SELECT farm_id, owner_id, status FROM caretakers WHERE id = $1`, [
    caretakerId,
  ]);
  return isCaretakerAssignable(rows[0], req);
};

// Pure: true when a task is visible to `caretakerId` — directly assigned to
// them, OR (only when NOT explicitly assigned to anyone) tied to a sow of
// theirs (`sowIsMine`, resolved by the caller). Delegates to the shared,
// centralized rule in utils/caretakerAccess.js — Phase 1 of the Caretaker
// Access redesign fixed this to no longer leak visibility of a task
// explicitly assigned to a DIFFERENT caretaker just because its sow belongs
// to the caller (see that module's own doc comment). Kept at this
// (task, caretakerId, sowIsMine) signature — a bare caretaker id, not an
// object — for backward compatibility with this file's existing call sites
// and tests. Exported for unit tests.
const isTaskVisibleToCaretaker = (row, caretakerId, sowIsMine) =>
  sharedIsTaskVisibleToCaretaker(row, { id: caretakerId }, sowIsMine);

// Resolves the caller's active caretaker relationship and verifies a single
// task both belongs to their farm and is visible to them under the same rule
// GET /api/tasks/mine uses. Returns { caretaker, row } on success or null
// (caller should respond 404).
const resolveMyVisibleTask = async (req, taskId) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;

  const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM tasks WHERE id = $1`, [taskId]);
  const row = rows[0];
  if (!row || row.farm_id !== caretaker.farm_id) return null;

  let sowIsMine = false;
  if (row.sow_id) {
    const { rows: sowRows } = await pool.query(`SELECT assigned_to FROM sows WHERE id = $1`, [row.sow_id]);
    sowIsMine = Boolean(sowRows[0]) && sowRows[0].assigned_to === caretaker.id;
  }

  if (!isTaskVisibleToCaretaker(row, caretaker.id, sowIsMine)) return null;
  return { caretaker, row };
};

// Pure: whether a task belongs in the OWNER's own Tasks list at all. An
// unassigned task is always an Owner task. A Caretaker-assigned task stays
// excluded here UNLESS the OWNER is the one who actually completed it, in
// which case it also surfaces in the Owner's own Completed tab. Exported for
// unit tests.
const isOwnerTask = (row) => {
  if (!row) return false;
  if (!row.assigned_to) return true;
  const completedBy = resolveCompletedByIdentity(row);
  return Boolean(completedBy) && completedBy.role === "owner";
};

// A plan's task done: mark its plan done too (same rules as Mark Done on
// the Health page — her current cycle, from the plan's window). Run inside
// the task's transaction; throws an httpError the caller sends back.
const completeLinkedPlan = async (client, req, taskRow) => {
  const record = await vaccinationRecords.loadRecordForUpdate(client, taskRow.vaccination_record_id);
  if (!record || record.completed) return;
  const { error } = await vaccinationRecords.applyComplete(req, record, client);
  if (error) throw httpError(error.status, error.message);
};

// A plan's task undone: undo its plan too (still her current cycle only).
const undoLinkedPlan = async (client, taskRow) => {
  const record = await vaccinationRecords.loadRecordForUpdate(client, taskRow.vaccination_record_id);
  if (!record || !record.completed) return;
  const { error } = await vaccinationRecords.applyUndo(record, client);
  if (error) throw httpError(error.status, error.message);
};

// A Health Assessment task undone: the assessment that completed it is
// flagged undone (current state only — the row and its history stay) and an
// 'undone' history entry is appended. Run inside the task's transaction.
const undoTaskAssessment = async (client, taskId, { actorUid, actorName, caretakerId = null }) => {
  const { rows: linked } = await client.query(
    `SELECT id, farm_id, owner_id, sow_id, sow_number, risk_level FROM health_assessments
     WHERE task_id = $1 AND undone_at IS NULL
     ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
    [taskId]
  );
  const assessment = linked[0];
  if (!assessment) return;
  await client.query(
    `UPDATE health_assessments
     SET undone_at = now(), undone_by = $2, undone_by_name = $3, updated_at = now()
     WHERE id = $1`,
    [assessment.id, actorUid, actorName]
  );
  await recordHealthActivity(client, {
    farmId: assessment.farm_id,
    ownerId: assessment.owner_id,
    sowId: assessment.sow_id,
    assessmentId: assessment.id,
    taskId,
    caretakerId,
    actorUid,
    actorName,
    action: "undone",
    sowNumber: assessment.sow_number,
    riskLevel: assessment.risk_level,
  });
};

// GET /api/tasks — every task in the request's active farm that is NOT
// assigned to a Caretaker, sorted by due date/time (nearest first).
const listTasks = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM tasks WHERE farm_id = $1`, [
      req.farmId,
    ]);

    const nameCache = new Map();
    const tasks = (
      await Promise.all(rows.filter(isOwnerTask).map((row) => serializeTask(row, nameCache)))
    ).sort((a, b) => `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`));

    res.json({ success: true, tasks });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load tasks." });
  }
};

// Pure: the exact complement of isOwnerTask — a task assigned to a
// Caretaker, whether the Owner assigned it or the Caretaker created it for
// themselves. Exported for unit tests.
const isCaretakerManagementTask = (row) => Boolean(row) && Boolean(row.assigned_to);

// GET /api/tasks/caretaker-management — every task in the request's active
// farm that IS assigned to a Caretaker, sorted by due date/time.
const listCaretakerManagementTasks = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM tasks WHERE farm_id = $1`, [
      req.farmId,
    ]);

    const nameCache = new Map();
    const tasks = (
      await Promise.all(rows.filter(isCaretakerManagementTask).map((row) => serializeTask(row, nameCache)))
    ).sort((a, b) => `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`));

    res.json({ success: true, tasks });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load caretaker tasks." });
  }
};

// ── Owner-notify-on-Caretaker-action ─────────────────────────────────────
// One-shot action-event notifications for the Owner, written to the same
// PostgreSQL notifications table notificationController.js reads.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a Caretaker-initiated task event. Exported
 *  for tests. */
const buildOwnerNotification = (type, fields) => {
  if (
    type !== "taskCompleted" &&
    type !== "taskReopened" &&
    type !== "taskCreated" &&
    type !== "taskEdited" &&
    type !== "taskDeleted"
  ) {
    return null;
  }
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: null,
    taskId: fields.taskId ?? null,
    healthAssessmentId: null,
    data: { caretakerName: fields.caretakerName || "", taskTitle: fields.taskTitle || "" },
  };
};

/** What kind of task it is — so the Owner's bell shows the task's own icon
 *  (Farm Task, Health Assessment, Heat Check, a vaccine / medicine /
 *  practice). Only what the caller passes; older notifications have none. */
const taskKindOf = (fields) => ({
  ...(fields.taskCategory ? { taskCategory: fields.taskCategory } : {}),
  ...(fields.taskAction ? { taskAction: fields.taskAction } : {}),
  ...(fields.careCategory ? { careCategory: fields.careCategory } : {}),
});

const TASK_TYPES = new Set(["taskCompleted", "taskReopened", "taskCreated", "taskEdited", "taskDeleted"]);

const notifyOwner = async (ownerId, farmId, type, fields) => {
  const notification = buildOwnerNotification(type, fields);
  if (!notification) return;
  if (TASK_TYPES.has(type)) notification.data = { ...notification.data, ...taskKindOf(fields) };
  await pool.query(
    `INSERT INTO notifications (type, farm_id, owner_id, sow_id, breeding_id, task_id, health_assessment_id, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      notification.type,
      farmId,
      ownerId,
      notification.sowId ?? null,
      notification.breedingId ?? null,
      notification.taskId ?? null,
      notification.healthAssessmentId ?? null,
      JSON.stringify(notification.data ?? {}),
    ]
  );
};

const actingCaretakerName = (req) =>
  req.userProfile?.displayName || req.userProfile?.email || "Caretaker";

// ── Owner-assigns-task-to-Caretaker notification ─────────────────────────
// One-shot, per-assignment-event notification for the assigned Caretaker.
// Written to the same PostgreSQL notifications table — see notifyOwner's
// comment above.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a Caretaker-facing task event. Exported
 *  for tests. */
const buildCaretakerNotification = (type, fields) => {
  if (
    type !== "taskAssigned" &&
    type !== "taskCompletedByOwner" &&
    type !== "taskEditedByOwner" &&
    type !== "taskDeletedByOwner" &&
    // The Owner undid (reopened) a task this Caretaker completed — the
    // user-facing wording is "Task Undone" (see translations), matching the
    // Caretaker-initiated `taskReopened` notification's own wording, but kept
    // as a distinct internal type so each side's copy/icon can differ and so
    // the existing `taskReopened` (Caretaker -> Owner) type is never
    // reused for the opposite direction.
    type !== "taskReopenedByOwner" &&
    // The task is no longer assigned to this Caretaker — either reassigned to
    // someone else or unassigned outright. No taskId (see below): they can no
    // longer see this task, so there is nothing to navigate to, same as
    // taskDeletedByOwner.
    type !== "taskUnassigned"
  ) {
    return null;
  }
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: null,
    taskId: type === "taskDeletedByOwner" || type === "taskUnassigned" ? null : fields.taskId ?? null,
    healthAssessmentId: null,
    data: {
      taskTitle: fields.taskTitle || "",
      // A Health Assessment task the Owner completed by doing the assessment.
      ...(fields.viaAssessment ? { viaAssessment: true, sowNumber: fields.sowNumber || "" } : {}),
    },
  };
};

const notifyCaretaker = async (caretakerId, farmId, type, fields) => {
  const notification = buildCaretakerNotification(type, fields);
  if (!notification) return;
  // Which kind of task — so the caretaker's bell shows its own icon too.
  notification.data = { ...notification.data, ...taskKindOf(fields) };
  await pool.query(
    `INSERT INTO notifications (type, farm_id, caretaker_id, sow_id, breeding_id, task_id, health_assessment_id, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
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

// Pure: an assignment notification fires only when `assignedTo` is part of
// the update AND actually changes to a different, real caretaker id.
// Exported for tests.
const shouldNotifyAssignment = (previous, next) => Boolean(next) && next !== previous;

// POST /api/tasks — create a task in the active farm.
const createTask = async (req, res) => {
  try {
    const body = req.body || {};
    const title = typeof body.title === "string" ? body.title.trim() : "";
    let dueDate = body.dueDate;
    // A task for a planned vaccine/medication/practice (its own category)
    // takes the plan's sow, date and caretaker.
    const forPlan = body.action === VACCINATION_RECORD_ACTION || body.category === VACCINATION_CATEGORY;

    if (!title) {
      return res.status(400).json({ success: false, message: "title is required." });
    }
    if (!forPlan && (!dueDate || !DATE_RE.test(dueDate))) {
      return res.status(400).json({ success: false, message: "dueDate must be in YYYY-MM-DD format." });
    }

    let category =
      typeof body.category === "string" && CATEGORIES.includes(body.category) ? body.category : "general";
    const dueTime =
      typeof body.dueTime === "string" && TIME_RE.test(body.dueTime) ? body.dueTime : "09:00";

    let sowId = null;
    if (body.sowId) {
      const owned = await assertSowInFarm(body.sowId, req);
      if (!owned) {
        return res.status(400).json({ success: false, message: "Sow not found." });
      }
      sowId = body.sowId;
    }

    let assignedTo = null;
    if (body.assignedTo) {
      const owned = await assertCaretakerInFarm(body.assignedTo, req);
      if (!owned) {
        return res.status(400).json({ success: false, message: "Caretaker not found." });
      }
      assignedTo = body.assignedTo;
    }

    // Health Assessment task — an explicit subtype, never inferred from the
    // title or category alone.
    let action = null;
    let vaccinationRecordId = null;
    if (forPlan) {
      // Vaccination / medication / practice task — one planned record of the
      // sow, done by its caretaker; the task's due date is the plan's date.
      if (!body.vaccinationRecordId) {
        return res.status(400).json({
          success: false,
          message: "Choose the planned vaccine, medicine or practice for this task.",
        });
      }
      const record = await loadLinkableRecord(pool, body.vaccinationRecordId);
      if (!record || record.farm_id !== req.farmId || record.owner_id !== req.user.uid) {
        return res.status(400).json({ success: false, message: "Planned record not found." });
      }
      // The pen cleaning / pen move is done by whoever farrows her.
      if (vaccinationRules.isPenPrep({ type: record.type, timingKey: record.timing_key, name: record.name })) {
        return res.status(400).json({
          success: false,
          message: "Whoever farrows her does this — change who farrows her on her gestation card instead.",
        });
      }
      if (!sowId) sowId = record.sow_id;
      const sowCaretaker = await sowAssignedTo(sowId);
      // No assignee chosen: it goes to the sow's own (active) caretaker.
      if (!assignedTo && sowCaretaker && (await assertCaretakerInFarm(sowCaretaker, req))) {
        assignedTo = sowCaretaker;
      }
      const invalid = validateVaccinationRecordTask({
        category: body.category === undefined ? VACCINATION_CATEGORY : category,
        sowId,
        assignedTo,
        sowAssignedTo: sowCaretaker,
        record,
      });
      if (invalid) return res.status(400).json({ success: false, message: invalid });
      // Only plans of her current gestation / lactation cycle.
      const access = await vaccinationRecords.cycleAccess({
        sowId: record.sow_id,
        breedingId: record.breeding_id,
        type: record.type,
        timingKey: record.timing_key,
        scheduledDate: record.scheduled_date,
      });
      if (access.error) return res.status(access.error.status).json({ success: false, message: access.error.message });
      action = VACCINATION_RECORD_ACTION;
      vaccinationRecordId = record.id;
      dueDate = record.scheduled_date;
      category = VACCINATION_CATEGORY;
    } else if (body.action === HEAT_CHECK_ACTION) {
      // Heat Check task — for a sow waiting for her pregnancy check; the
      // sow's caretaker, or nobody (the Owner's own).
      const invalid = validateHeatCheckTask({
        category,
        sowId,
        assignedTo,
        sowAssignedTo: await sowAssignedTo(sowId),
      });
      if (invalid) return res.status(400).json({ success: false, message: invalid });
      if (!(await waitingBreedingOf(sowId))) {
        return res.status(400).json({ success: false, message: NOT_WAITING_MESSAGE });
      }
      // One open Heat Check task per sow.
      if (await openHeatCheckTaskOf(sowId)) {
        return res.status(409).json({ success: false, reason: "HEAT_CHECK_TASK_EXISTS", message: DUPLICATE_MESSAGE });
      }
      action = HEAT_CHECK_ACTION;
    } else if (body.action !== undefined && body.action !== null) {
      if (body.action !== HEALTH_ASSESSMENT_ACTION) {
        return res.status(400).json({ success: false, message: "Invalid task action." });
      }
      const invalid = validateHealthAssessmentTask({
        category,
        sowId,
        assignedTo,
        sowAssignedTo: await sowAssignedTo(sowId),
        // The Owner may keep one for themselves (they can assess any sow).
        ownerOwn: !assignedTo,
      });
      if (invalid) return res.status(400).json({ success: false, message: invalid });
      // Only for a sow that can be assessed now (in gestation / after farrowing).
      if (!(await sowAssessableStage(sowId))) {
        return res.status(400).json({ success: false, message: NOT_ASSESSABLE_MESSAGE });
      }
      action = HEALTH_ASSESSMENT_ACTION;
    }

    let rows;
    try {
      ({ rows } = await pool.query(
        `INSERT INTO tasks (
           farm_id, owner_id, sow_id, assigned_to, created_by, title, description, category,
           due_date, due_time, completed, action, vaccination_record_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,$11,$12)
         RETURNING ${SELECT_COLUMNS}`,
        [
          req.farmId,
          req.user.uid,
          sowId,
          assignedTo,
          req.user.uid,
          title,
          typeof body.description === "string" ? body.description.trim() : "",
          category,
          dueDate,
          dueTime,
          action,
          vaccinationRecordId,
        ]
      ));
    } catch (insertError) {
      // uq_tasks_vaccination_record — someone made a task for this plan first.
      if (insertError?.code === "23505") {
        return res.status(409).json({ success: false, message: "This plan already has a task." });
      }
      throw insertError;
    }
    const saved = rows[0];

    // Notify the newly assigned Caretaker, if any. Never blocks the Owner's
    // own create response if it fails.
    if (assignedTo) {
      try {
        await notifyCaretaker(assignedTo, req.farmId, "taskAssigned", {
          taskId: saved.id,
          taskTitle: title,
          sowId,
          taskCategory: category,
          taskAction: action,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.status(201).json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create task." });
  }
};

// PATCH /api/tasks/:id — edit fields. Farm-scoped. Single-table (tasks
// only) — no PostgreSQL transaction is needed here, unlike removeCaretaker/
// breeding farrowing, since nothing else is ever written as part of this.
const updateTask = async (req, res) => {
  try {
    const { rows: existingRows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM tasks WHERE id = $1`, [
      req.params.id,
    ]);
    const current = existingRows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    const body = req.body || {};
    // A plan's task: its sow, category and due date come from the plan.
    const forPlan = isVaccinationRecordTask(current);
    if (forPlan) {
      const invalid = vaccinationRecordTaskEditError(body, current, await sowAssignedTo(current.sow_id));
      if (invalid) return res.status(400).json({ success: false, message: invalid });
    } else if (body.category === VACCINATION_CATEGORY) {
      // That category is only for a task made for a plan.
      return res.status(400).json({
        success: false,
        message: "To give a planned vaccine, medicine or practice, create a new task for it.",
      });
    }
    const setClauses = ["updated_at = now()"];
    const values = [];
    const changedKeys = [];

    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (!title) {
        return res.status(400).json({ success: false, message: "title cannot be empty." });
      }
      values.push(title);
      setClauses.push(`title = $${values.length}`);
      changedKeys.push("title");
    }
    if (typeof body.description === "string") {
      values.push(body.description.trim());
      setClauses.push(`description = $${values.length}`);
      changedKeys.push("description");
    }
    if (body.category !== undefined && !(forPlan && body.category === current.category)) {
      if (!CATEGORIES.includes(body.category)) {
        return res.status(400).json({ success: false, message: "Invalid category." });
      }
      values.push(body.category);
      setClauses.push(`category = $${values.length}`);
      changedKeys.push("category");
    }
    if (body.dueDate !== undefined && !(forPlan && body.dueDate === current.due_date)) {
      if (!DATE_RE.test(body.dueDate)) {
        return res.status(400).json({ success: false, message: "dueDate must be in YYYY-MM-DD format." });
      }
      values.push(body.dueDate);
      setClauses.push(`due_date = $${values.length}`);
      changedKeys.push("dueDate");
    }
    if (body.dueTime !== undefined) {
      if (!TIME_RE.test(body.dueTime)) {
        return res.status(400).json({ success: false, message: "dueTime must be in HH:mm format." });
      }
      values.push(body.dueTime);
      setClauses.push(`due_time = $${values.length}`);
      changedKeys.push("dueTime");
    }
    let nextSowId; // undefined = untouched this request
    if (body.sowId !== undefined && !(forPlan && body.sowId === current.sow_id)) {
      if (body.sowId === null || body.sowId === "") {
        nextSowId = null;
      } else {
        const owned = await assertSowInFarm(body.sowId, req);
        if (!owned) {
          return res.status(400).json({ success: false, message: "Sow not found." });
        }
        nextSowId = body.sowId;
      }
      values.push(nextSowId);
      setClauses.push(`sow_id = $${values.length}`);
      changedKeys.push("sowId");
    }
    let nextAssignedTo; // undefined = untouched this request
    if (body.assignedTo !== undefined) {
      if (body.assignedTo === null || body.assignedTo === "") {
        nextAssignedTo = null;
      } else {
        const owned = await assertCaretakerInFarm(body.assignedTo, req);
        if (!owned) {
          return res.status(400).json({ success: false, message: "Caretaker not found." });
        }
        nextAssignedTo = body.assignedTo;
      }
      values.push(nextAssignedTo);
      setClauses.push(`assigned_to = $${values.length}`);
      changedKeys.push("assignedTo");
    }

    // Health Assessment task subtype. Explicit body.action sets/clears it; an
    // edit that takes the task out of shape (category no longer Health
    // Monitoring, or no related sow) turns it back into an ordinary task.
    // (A plan's task keeps its own subtype — checked above.)
    if (!forPlan) {
      const finalCategory = body.category !== undefined ? body.category : current.category;
      const finalSowId = nextSowId !== undefined ? nextSowId : current.sow_id ?? null;
      const finalAssignedTo = nextAssignedTo !== undefined ? nextAssignedTo : current.assigned_to ?? null;
      let nextAction = current.action ?? null;
      if (body.action !== undefined) {
        if (body.action !== null && body.action !== HEALTH_ASSESSMENT_ACTION && body.action !== HEAT_CHECK_ACTION) {
          return res.status(400).json({ success: false, message: "Invalid task action." });
        }
        nextAction = body.action;
        if (nextAction === HEAT_CHECK_ACTION) {
          const invalid = validateHeatCheckTask({
            category: finalCategory,
            sowId: finalSowId,
            assignedTo: finalAssignedTo,
            sowAssignedTo: await sowAssignedTo(finalSowId),
          });
          if (invalid) return res.status(400).json({ success: false, message: invalid });
          if (finalSowId !== current.sow_id && !(await waitingBreedingOf(finalSowId))) {
            return res.status(400).json({ success: false, message: NOT_WAITING_MESSAGE });
          }
        } else if (nextAction) {
          const invalid = validateHealthAssessmentTask({
            category: finalCategory,
            sowId: finalSowId,
            assignedTo: finalAssignedTo,
            sowAssignedTo: await sowAssignedTo(finalSowId),
            // The Owner may keep it (or take it back) for themselves.
            ownerOwn: !finalAssignedTo && current.action === HEALTH_ASSESSMENT_ACTION,
          });
          if (invalid) return res.status(400).json({ success: false, message: invalid });
          // Moved to another sow: she must be assessable now.
          if (finalSowId !== current.sow_id && !(await sowAssessableStage(finalSowId))) {
            return res.status(400).json({ success: false, message: NOT_ASSESSABLE_MESSAGE });
          }
        }
      } else if (
        nextAction &&
        (!finalSowId ||
          finalCategory !== (nextAction === HEAT_CHECK_ACTION ? HEAT_CHECK_CATEGORY : HEALTH_MONITORING_CATEGORY))
      ) {
        nextAction = null;
      }
      if (nextAction !== (current.action ?? null)) {
        values.push(nextAction);
        setClauses.push(`action = $${values.length}`);
        changedKeys.push("action");
      }
    }

    const previousAssignedTo = current.assigned_to ?? null;
    values.push(req.params.id);
    const { rows } = await pool.query(
      `UPDATE tasks SET ${setClauses.join(", ")} WHERE id = $${values.length} RETURNING ${SELECT_COLUMNS}`,
      values
    );
    const saved = rows[0];

    // Notify the newly assigned Caretaker only on an actual assignment
    // change; otherwise, if the task stays assigned to the same Caretaker
    // and some other field changed, notify that Caretaker of the edit
    // instead. Never blocks the Owner's own update response if either fails.
    const finalAssignedTo = nextAssignedTo !== undefined ? nextAssignedTo : previousAssignedTo;
    const titleForNotify = changedKeys.includes("title") ? saved.title : current.title;
    const sowForNotify = nextSowId !== undefined ? nextSowId : current.sow_id ?? null;

    if (shouldNotifyAssignment(previousAssignedTo, nextAssignedTo)) {
      try {
        await notifyCaretaker(nextAssignedTo, req.farmId, "taskAssigned", {
          taskId: req.params.id,
          taskTitle: titleForNotify,
          sowId: sowForNotify,
          taskCategory: saved.category,
          taskAction: saved.action ?? null,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    } else if (finalAssignedTo && changedKeys.some((key) => key !== "assignedTo")) {
      try {
        await notifyCaretaker(finalAssignedTo, req.farmId, "taskEditedByOwner", {
          taskId: req.params.id,
          taskTitle: titleForNotify,
          sowId: sowForNotify,
          taskCategory: saved.category,
          taskAction: saved.action ?? null,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    // Separately — and independently of the branch above — tell the PREVIOUS
    // Caretaker when they lose the task: reassigned to someone else, or
    // unassigned outright. Fires whenever `assignedTo` was actually part of
    // this request AND really changed away from a real previous assignee;
    // never on a no-op re-save of the same assignee, and never when
    // `assignedTo` wasn't touched at all (`nextAssignedTo === undefined`).
    if (nextAssignedTo !== undefined && previousAssignedTo && nextAssignedTo !== previousAssignedTo) {
      try {
        await notifyCaretaker(previousAssignedTo, req.farmId, "taskUnassigned", {
          taskTitle: titleForNotify,
          sowId: sowForNotify,
          taskCategory: saved.category,
          taskAction: saved.action ?? null,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    // A task is visible to a Caretaker via EITHER a direct assignedTo match
    // OR being tied to one of their own assigned sows (isTaskVisibleToCaretaker
    // above) — so changing sowId alone can silently add/remove a DIFFERENT
    // Caretaker's visibility into this task, independent of assignedTo. Only
    // runs when sowId was actually part of this request AND its value really
    // changed (a no-op re-save of the same sowId must not notify anyone).
    // `alreadyHandled` excludes whoever the two assignedTo-based branches
    // above already notified (or who already holds the assignment and so
    // already always sees this task) — a Caretaker who is both the task's
    // direct assignee AND the old/new sow's caretaker must not get a second,
    // redundant notification for the same event.
    // (Not for the Owner's own Health Assessment task — no caretaker sees it.)
    const ownersOwnAssessmentTask = isHealthAssessmentTask(saved) && !finalAssignedTo;
    if (nextSowId !== undefined && !ownersOwnAssessmentTask) {
      const oldSowId = current.sow_id ?? null;
      const newSowId = nextSowId;
      if (oldSowId !== newSowId) {
        const resolveSowCaretaker = async (sowId) => {
          if (!sowId) return null;
          const { rows: sowRows } = await pool.query(`SELECT assigned_to FROM sows WHERE id = $1`, [sowId]);
          return sowRows[0]?.assigned_to ?? null;
        };
        const [oldSowCaretaker, newSowCaretaker] = await Promise.all([
          resolveSowCaretaker(oldSowId),
          resolveSowCaretaker(newSowId),
        ]);

        if (oldSowCaretaker !== newSowCaretaker) {
          const alreadyHandled = new Set([previousAssignedTo, finalAssignedTo].filter(Boolean));

          if (oldSowCaretaker && !alreadyHandled.has(oldSowCaretaker)) {
            try {
              await notifyCaretaker(oldSowCaretaker, req.farmId, "taskUnassigned", {
                taskTitle: titleForNotify,
                sowId: oldSowId,
                taskCategory: saved.category,
                taskAction: saved.action ?? null,
              });
            } catch (notifyError) {
              console.error(notifyError);
            }
          }

          if (newSowCaretaker && !alreadyHandled.has(newSowCaretaker)) {
            try {
              await notifyCaretaker(newSowCaretaker, req.farmId, "taskAssigned", {
                taskId: req.params.id,
                taskTitle: titleForNotify,
                sowId: newSowId,
                taskCategory: saved.category,
                taskAction: saved.action ?? null,
              });
            } catch (notifyError) {
              console.error(notifyError);
            }
          }
        }
      }
    }

    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update task." });
  }
};

// POST /api/tasks/:id/complete — mark a task done. Farm-scoped. Leaves
// completed_by null (resolveCompletedByIdentity then resolves the Owner as
// completer via owner_id).
const completeTask = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM tasks WHERE id = $1`, [
      req.params.id,
    ]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    // completed_at = now() (not a date-only string) — see neon-schema.sql's
    // comment on that column: completed-task/history lists sort by exact
    // completion time, and same-day completions need a real order between
    // them.
    // A Health Assessment task is completed by doing the sow's Health Risk
    // Assessment ("Do Assessment" → POST /api/health-assessments with taskId),
    // never by ticking it — so it is never "done" without an assessment.
    // …unless the sow can't be assessed any more (farrowed past weaning, or
    // the pregnancy failed) — then the Owner may close it.
    if (isHealthAssessmentTask(current) && (await sowAssessableStage(current.sow_id))) {
      return res.status(409).json({
        success: false,
        reason: "HEALTH_ASSESSMENT_TASK",
        message: "Complete this task by doing the Health Assessment for its sow.",
      });
    }
    // A Heat Check task is completed by recording the heat check — unless the
    // pregnancy was already decided ("Not needed any more"); then it may close.
    if (isHeatCheckTask(current) && (await waitingBreedingOf(current.sow_id))) {
      return res.status(409).json({
        success: false,
        reason: "HEAT_CHECK_TASK",
        message: "Complete this task by recording the heat check for its sow.",
      });
    }
    const completeSql = `UPDATE tasks SET completed = true, completed_at = now(), updated_at = now() WHERE id = $1 RETURNING ${SELECT_COLUMNS}`;
    let saved;
    if (isVaccinationRecordTask(current)) {
      // The plan is marked done in the same transaction.
      try {
        saved = await withTransaction(async (client) => {
          await completeLinkedPlan(client, req, current);
          const { rows: done } = await client.query(completeSql, [req.params.id]);
          return done[0];
        });
      } catch (error) {
        if (error.httpStatus) return sendHttpError(res, error);
        throw error;
      }
    } else {
      const { rows: updatedRows } = await pool.query(completeSql, [req.params.id]);
      saved = updatedRows[0];
    }

    // The inverse of completeMyTask's notifyOwner call below — only fires
    // when the Owner completes a task actually assigned to a Caretaker.
    if (current.assigned_to) {
      try {
        await notifyCaretaker(current.assigned_to, current.farm_id, "taskCompletedByOwner", {
          taskTitle: current.title,
          sowId: current.sow_id ?? null,
          taskId: req.params.id,
          taskCategory: current.category,
          taskAction: current.action ?? null,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to complete task." });
  }
};

// POST /api/tasks/:id/reopen — mark a completed task incomplete again.
// Farm-scoped, and only the person who actually completed it may reopen it.
const reopenTask = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM tasks WHERE id = $1`, [
      req.params.id,
    ]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    if (!canReopenTask(current, req.user.uid)) {
      return res.status(403).json({
        success: false,
        message: "Only the person who completed this task can reopen it.",
      });
    }

    const reopenSql = `UPDATE tasks SET completed = false, completed_at = NULL, completion_notes = NULL, completed_by = NULL,
         updated_at = now() WHERE id = $1 RETURNING ${SELECT_COLUMNS}`;
    let saved;
    if (isHeatCheckTask(current)) {
      // Undo: the heat check that completed it is removed too.
      saved = await withTransaction(async (client) => {
        await removeTaskChecks(client, req.params.id);
        const { rows: reopened } = await client.query(reopenSql, [req.params.id]);
        return reopened[0];
      });
    } else if (isHealthAssessmentTask(current)) {
      // Undo: the assessment that completed it is undone too (current state
      // only — history kept), in the same transaction. Same as the caretaker.
      const ownerName = req.userProfile?.displayName || req.userProfile?.email || "Owner";
      saved = await withTransaction(async (client) => {
        await undoTaskAssessment(client, req.params.id, { actorUid: req.user.uid, actorName: ownerName });
        const { rows: reopened } = await client.query(reopenSql, [req.params.id]);
        return reopened[0];
      });
    } else if (isVaccinationRecordTask(current)) {
      // The plan is undone in the same transaction.
      try {
        saved = await withTransaction(async (client) => {
          await undoLinkedPlan(client, current);
          const { rows: reopened } = await client.query(reopenSql, [req.params.id]);
          return reopened[0];
        });
      } catch (error) {
        if (error.httpStatus) return sendHttpError(res, error);
        throw error;
      }
    } else {
      const { rows: updatedRows } = await pool.query(reopenSql, [req.params.id]);
      saved = updatedRows[0];
    }

    // The inverse of completeMyTask's notifyOwner call — only fires when the
    // Owner undoes a task actually assigned to a Caretaker. The Owner is the
    // one acting here, so they are never notified of their own action.
    if (current.assigned_to) {
      try {
        await notifyCaretaker(current.assigned_to, current.farm_id, "taskReopenedByOwner", {
          taskTitle: current.title,
          sowId: current.sow_id ?? null,
          taskId: req.params.id,
          taskCategory: current.category,
          taskAction: current.action ?? null,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to reopen task." });
  }
};

// DELETE /api/tasks/:id — hard delete. Farm-scoped.
const deleteTask = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM tasks WHERE id = $1`, [
      req.params.id,
    ]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    await pool.query(`DELETE FROM tasks WHERE id = $1`, [req.params.id]);

    // Captured above BEFORE the delete, since the row won't exist to read
    // afterward.
    if (current.assigned_to) {
      try {
        await notifyCaretaker(current.assigned_to, current.farm_id, "taskDeletedByOwner", {
          taskTitle: current.title,
          sowId: current.sow_id ?? null,
          taskCategory: current.category,
          taskAction: current.action ?? null,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, message: "Task deleted successfully." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete task." });
  }
};

// GET /api/tasks/mine — the signed-in Caretaker's own visible tasks: directly
// assigned to them, or tied to one of their assigned sows.
const getMyTasks = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    // Phase 1 Caretaker Access fix: the second branch only applies to a task
    // with NO explicit assignee (`assigned_to IS NULL`) — mirrors
    // utils/caretakerAccess.js's isTaskVisibleToCaretaker exactly. A task the
    // Owner explicitly assigned to a DIFFERENT caretaker must never become
    // visible here just because its sow happens to be assigned to the caller.
    const { rows } = await pool.query(
      `SELECT ${SELECT_COLUMNS} FROM tasks
       WHERE farm_id = $1
         AND (
           assigned_to = $2
           OR (assigned_to IS NULL AND (action IS NULL OR action NOT IN ('health_assessment', 'heat_check'))
               -- The Owner's own ("Me") tasks stay the Owner's.
               AND created_by IS NOT NULL AND created_by IS DISTINCT FROM owner_id
               AND sow_id IN (SELECT id FROM sows WHERE farm_id = $1 AND assigned_to = $2 AND NOT archived))
         )`,
      [caretaker.farm_id, caretaker.id]
    );

    const nameCache = new Map();
    const tasks = (await Promise.all(rows.map((row) => serializeTask(row, nameCache)))).sort((a, b) =>
      `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`)
    );

    res.json({ success: true, tasks });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load tasks." });
  }
};

// POST /api/tasks/mine/:id/complete — the signed-in Caretaker completes one
// of their own visible tasks, with optional completion notes. completedBy is
// always the caller's own verified uid — never accepted from the client.
const completeMyTask = async (req, res) => {
  try {
    const resolved = await resolveMyVisibleTask(req, req.params.id);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    const { caretaker, row } = resolved;
    // A Health Assessment task is completed by submitting the sow's Health
    // Risk Assessment (POST /api/health-assessments/mine with taskId) — never
    // by ticking it, so it can't be marked done without the assessment.
    if (isHealthAssessmentTask(row)) {
      return res.status(409).json({
        success: false,
        reason: "HEALTH_ASSESSMENT_TASK",
        message: "Complete this task by submitting the Health Assessment for its sow.",
      });
    }
    // A Heat Check task is completed by recording the heat check.
    if (isHeatCheckTask(row)) {
      return res.status(409).json({
        success: false,
        reason: "HEAT_CHECK_TASK",
        message: "Complete this task by recording the heat check for its sow.",
      });
    }
    const body = req.body || {};
    const notes = typeof body.completionNotes === "string" ? body.completionNotes.trim() : "";

    // completed_at = now() — see completeTask's identical comment above.
    const completeSql = `UPDATE tasks SET completed = true, completed_at = now(), completion_notes = $1, completed_by = $2,
         updated_at = now() WHERE id = $3 RETURNING ${SELECT_COLUMNS}`;
    let saved;
    if (isVaccinationRecordTask(row)) {
      // Giving the planned vaccine / medication / practice: the plan is marked
      // done (by this caretaker, with these notes) in the same transaction.
      if ((await sowAssignedTo(row.sow_id)) !== caretaker.id) {
        return res.status(403).json({ success: false, message: "This sow is no longer assigned to you." });
      }
      try {
        saved = await withTransaction(async (client) => {
          await completeLinkedPlan(client, req, row);
          const { rows: done } = await client.query(completeSql, [notes || null, req.user.uid, req.params.id]);
          return done[0];
        });
      } catch (error) {
        if (error.httpStatus) return sendHttpError(res, error);
        throw error;
      }
    } else {
      const { rows } = await pool.query(completeSql, [notes || null, req.user.uid, req.params.id]);
      saved = rows[0];
    }

    try {
      await notifyOwner(caretaker.owner_id, caretaker.farm_id, "taskCompleted", {
        caretakerName: actingCaretakerName(req),
        taskTitle: row.title,
        taskCategory: row.category,
        taskAction: row.action ?? null,
        sowId: row.sow_id ?? null,
        taskId: req.params.id,
      });
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to complete task." });
  }
};

// POST /api/tasks/mine/:id/reopen — the signed-in Caretaker un-completes one
// of their own visible tasks. Only the person who actually completed it may
// reopen it: if the Owner completed this Caretaker-assigned task themselves,
// the assigned Caretaker can still see it but cannot reopen it here.
const reopenMyTask = async (req, res) => {
  try {
    const resolved = await resolveMyVisibleTask(req, req.params.id);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    const { caretaker, row } = resolved;

    if (!canReopenTask(row, req.user.uid)) {
      return res.status(403).json({
        success: false,
        message: "Only the person who completed this task can reopen it.",
      });
    }

    let saved;
    if (isHeatCheckTask(row)) {
      // Undo: the heat check that completed it is removed too.
      saved = await withTransaction(async (client) => {
        await removeTaskChecks(client, req.params.id);
        const { rows: reopened } = await client.query(
          `UPDATE tasks SET completed = false, completed_at = NULL, completion_notes = NULL, completed_by = NULL,
             updated_at = now() WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
          [req.params.id]
        );
        return reopened[0];
      });
    } else if (isHealthAssessmentTask(row)) {
      // Health Assessment task Undo — ONE transaction:
      //   task: Completed → Pending (createdAt / due date untouched);
      //   the assessment that completed it: flagged undone (current state
      //   only — the row and its history stay, never deleted);
      //   history: an 'undone' entry is appended.
      // Only while the sow is still assigned to this caretaker.
      if ((await sowAssignedTo(row.sow_id)) !== caretaker.id) {
        return res.status(403).json({
          success: false,
          message: "This sow is no longer assigned to you.",
        });
      }
      const actorName = actingCaretakerName(req);
      saved = await withTransaction(async (client) => {
        await undoTaskAssessment(client, req.params.id, {
          actorUid: req.user.uid,
          actorName,
          caretakerId: caretaker.id,
        });
        const { rows: reopened } = await client.query(
          `UPDATE tasks SET completed = false, completed_at = NULL, completion_notes = NULL, completed_by = NULL,
             updated_at = now() WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
          [req.params.id]
        );
        return reopened[0];
      });
    } else if (isVaccinationRecordTask(row)) {
      // Undo: the plan is undone too, in the same transaction.
      if ((await sowAssignedTo(row.sow_id)) !== caretaker.id) {
        return res.status(403).json({ success: false, message: "This sow is no longer assigned to you." });
      }
      try {
        saved = await withTransaction(async (client) => {
          await undoLinkedPlan(client, row);
          const { rows: reopened } = await client.query(
            `UPDATE tasks SET completed = false, completed_at = NULL, completion_notes = NULL, completed_by = NULL,
               updated_at = now() WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
            [req.params.id]
          );
          return reopened[0];
        });
      } catch (error) {
        if (error.httpStatus) return sendHttpError(res, error);
        throw error;
      }
    } else {
      const { rows } = await pool.query(
        `UPDATE tasks SET completed = false, completed_at = NULL, completion_notes = NULL, completed_by = NULL,
           updated_at = now() WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
        [req.params.id]
      );
      saved = rows[0];
    }

    try {
      await notifyOwner(caretaker.owner_id, caretaker.farm_id, "taskReopened", {
        caretakerName: actingCaretakerName(req),
        taskTitle: row.title,
        taskCategory: row.category,
        taskAction: row.action ?? null,
        sowId: row.sow_id ?? null,
        taskId: req.params.id,
      });
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to reopen task." });
  }
};

// POST /api/tasks/mine — the signed-in Caretaker creates a task for
// themselves. assignedTo/createdBy are always forced to the caller's own
// identity server-side and never read from the request body.
const createMyTask = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    const body = req.body || {};
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const dueDate = body.dueDate;

    if (!title) {
      return res.status(400).json({ success: false, message: "title is required." });
    }
    if (!dueDate || !DATE_RE.test(dueDate)) {
      return res.status(400).json({ success: false, message: "dueDate must be in YYYY-MM-DD format." });
    }

    const category =
      typeof body.category === "string" && CATEGORIES.includes(body.category) ? body.category : "general";
    const dueTime =
      typeof body.dueTime === "string" && TIME_RE.test(body.dueTime) ? body.dueTime : "09:00";
    if (category === VACCINATION_CATEGORY) {
      return res.status(400).json({ success: false, message: OWNER_ONLY_PLAN_TASK });
    }

    let sowId = null;
    if (body.sowId) {
      const { rows: sowRows } = await pool.query(`SELECT farm_id, assigned_to FROM sows WHERE id = $1`, [
        body.sowId,
      ]);
      const sowRow = sowRows[0];
      const isMySow = Boolean(sowRow) && sowRow.farm_id === caretaker.farm_id && sowRow.assigned_to === caretaker.id;
      if (!isMySow) {
        return res.status(400).json({ success: false, message: "Sow not found." });
      }
      sowId = body.sowId;
    }

    const { rows } = await pool.query(
      `INSERT INTO tasks (
         farm_id, owner_id, sow_id, assigned_to, created_by, title, description, category,
         due_date, due_time, completed
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false)
       RETURNING ${SELECT_COLUMNS}`,
      [
        caretaker.farm_id,
        caretaker.owner_id,
        sowId,
        caretaker.id,
        req.user.uid,
        title,
        typeof body.description === "string" ? body.description.trim() : "",
        category,
        dueDate,
        dueTime,
      ]
    );
    const saved = rows[0];

    try {
      await notifyOwner(caretaker.owner_id, caretaker.farm_id, "taskCreated", {
        caretakerName: actingCaretakerName(req),
        taskTitle: title,
        taskCategory: category,
        sowId,
        taskId: saved.id,
      });
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.status(201).json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create task." });
  }
};

// Pure: a Caretaker may edit/delete only a task they themselves created —
// created_by is the caller's own verified uid, set once at creation and
// never re-assignable. Exported for unit tests.
const isTaskOwnedByCreator = (row, callerUid) =>
  Boolean(row) && Boolean(callerUid) && row.created_by === callerUid;

// PATCH /api/tasks/mine/:id — the signed-in Caretaker edits a task THEY
// created. Same field validation as the Owner's own updateTask, minus
// assignedTo — a Caretaker's own task always stays assigned to themselves.
const updateMyTask = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    const { rows: existingRows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM tasks WHERE id = $1`, [
      req.params.id,
    ]);
    const current = existingRows[0];
    if (!current || current.farm_id !== caretaker.farm_id || !isTaskOwnedByCreator(current, req.user.uid)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    const body = req.body || {};
    const setClauses = ["updated_at = now()"];
    const values = [];
    const changedKeys = [];

    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (!title) {
        return res.status(400).json({ success: false, message: "title cannot be empty." });
      }
      values.push(title);
      setClauses.push(`title = $${values.length}`);
      changedKeys.push("title");
    }
    if (typeof body.description === "string") {
      values.push(body.description.trim());
      setClauses.push(`description = $${values.length}`);
      changedKeys.push("description");
    }
    if (body.category !== undefined) {
      if (!CATEGORIES.includes(body.category)) {
        return res.status(400).json({ success: false, message: "Invalid category." });
      }
      if (body.category === VACCINATION_CATEGORY && current.category !== VACCINATION_CATEGORY) {
        return res.status(400).json({ success: false, message: OWNER_ONLY_PLAN_TASK });
      }
      values.push(body.category);
      setClauses.push(`category = $${values.length}`);
      changedKeys.push("category");
    }
    if (body.dueDate !== undefined) {
      if (!DATE_RE.test(body.dueDate)) {
        return res.status(400).json({ success: false, message: "dueDate must be in YYYY-MM-DD format." });
      }
      values.push(body.dueDate);
      setClauses.push(`due_date = $${values.length}`);
      changedKeys.push("dueDate");
    }
    if (body.dueTime !== undefined) {
      if (!TIME_RE.test(body.dueTime)) {
        return res.status(400).json({ success: false, message: "dueTime must be in HH:mm format." });
      }
      values.push(body.dueTime);
      setClauses.push(`due_time = $${values.length}`);
      changedKeys.push("dueTime");
    }
    let nextSowId;
    if (body.sowId !== undefined) {
      if (body.sowId === null || body.sowId === "") {
        nextSowId = null;
      } else {
        const { rows: sowRows } = await pool.query(`SELECT farm_id, assigned_to FROM sows WHERE id = $1`, [
          body.sowId,
        ]);
        const sowRow = sowRows[0];
        const isMySow =
          Boolean(sowRow) && sowRow.farm_id === caretaker.farm_id && sowRow.assigned_to === caretaker.id;
        if (!isMySow) {
          return res.status(400).json({ success: false, message: "Sow not found." });
        }
        nextSowId = body.sowId;
      }
      values.push(nextSowId);
      setClauses.push(`sow_id = $${values.length}`);
      changedKeys.push("sowId");
    }

    values.push(req.params.id);
    const { rows } = await pool.query(
      `UPDATE tasks SET ${setClauses.join(", ")} WHERE id = $${values.length} RETURNING ${SELECT_COLUMNS}`,
      values
    );
    const saved = rows[0];

    // Notify the Owner, but only on an actual field change.
    if (changedKeys.length > 0) {
      try {
        await notifyOwner(caretaker.owner_id, caretaker.farm_id, "taskEdited", {
          caretakerName: actingCaretakerName(req),
          taskTitle: changedKeys.includes("title") ? saved.title : current.title,
          taskCategory: saved.category,
          taskAction: saved.action ?? null,
          sowId: nextSowId !== undefined ? nextSowId : current.sow_id ?? null,
          taskId: req.params.id,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update task." });
  }
};

// DELETE /api/tasks/mine/:id — the signed-in Caretaker deletes a task THEY
// created. Never permits deleting a task merely assigned to them by the
// Owner.
const deleteMyTask = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM tasks WHERE id = $1`, [
      req.params.id,
    ]);
    const current = rows[0];
    if (!current || current.farm_id !== caretaker.farm_id || !isTaskOwnedByCreator(current, req.user.uid)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    await pool.query(`DELETE FROM tasks WHERE id = $1`, [req.params.id]);

    try {
      await notifyOwner(caretaker.owner_id, caretaker.farm_id, "taskDeleted", {
        caretakerName: actingCaretakerName(req),
        taskTitle: current.title,
        sowId: current.sow_id ?? null,
        taskCategory: current.category,
        taskAction: current.action ?? null,
      });
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.json({ success: true, message: "Task deleted successfully." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete task." });
  }
};

module.exports = {
  listTasks,
  createTask,
  updateTask,
  completeTask,
  reopenTask,
  deleteTask,
  getMyTasks,
  completeMyTask,
  reopenMyTask,
  createMyTask,
  updateMyTask,
  deleteMyTask,
  listCaretakerManagementTasks,
  // used by vaccinationRecordController (a plan's task follows its plan)
  notifyOwner,
  notifyCaretaker,
  actingCaretakerName,
  // exported for unit tests (pure functions — no database call)
  isTaskVisibleToCaretaker,
  isOwnerTask,
  isCaretakerManagementTask,
  isCaretakerAssignable,
  buildOwnerNotification,
  buildCaretakerNotification,
  shouldNotifyAssignment,
  resolveCompletedByIdentity,
  resolveCreatedByIdentity,
  canReopenTask,
  isTaskOwnedByCreator,
};
