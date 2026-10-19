// Schedule recheck — from View Assessment, a follow-up Health Assessment task
// (tasks.action = 'health_assessment') for the same sow. It is an ordinary
// Health Assessment task: whoever does it is notified, and submitting her
// next assessment completes it. Nothing new is stored — "Recheck scheduled"
// is the sow's open Health Assessment task.
//
// Who does it: the Owner picks — any active caretaker of the farm, or "Me"
// (an unassigned Health Assessment task only the Owner sees; the Owner's own
// assessment completes it). A caretaker who schedules one does it themself.
//
// Rules: only the sow's latest assessment, only Monitor / Needs Attention,
// only while she can be assessed (in gestation, or after farrowing until
// weaning), one open Health Assessment task per sow, due today or later and
// not past weaning.

const { pool } = require("../config/postgres");
const { findMyActiveCaretaker, canSubmitHealthAssessment } = require("../utils/caretakerAccess");
const { HEALTH_ASSESSMENT_ACTION, HEALTH_MONITORING_CATEGORY } = require("../utils/healthAssessmentTasks");
const { stageLoader } = require("../utils/assessmentStage");
const { manilaToday } = require("../utils/gestation");
const tasks = require("./taskController");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_TITLE = 120;
const MAX_DESCRIPTION = 500;

const REASON_MESSAGES = {
  normal: "A recheck is only for a Monitor or Needs Attention result.",
  notLatest: "Only the sow's latest assessment can schedule a recheck.",
  notAssessable: "This sow can't be assessed now (in gestation, or after farrowing until weaning).",
  noCaretaker: "Pick who will do the recheck — a caretaker, or you.",
  scheduled: "This sow already has an open Health Assessment task.",
};

const ASSESSMENT_COLUMNS = `id, farm_id, owner_id, breeding_id, sow_id, sow_number, risk_level,
  assessment_date::text AS assessment_date, undone_at`;

/** Pure: why this assessment can't schedule a recheck (a REASON_MESSAGES
 *  key), or null. `latestId` is the sow's latest current assessment;
 *  `archived` whether the sow was archived; `openTask` her open Health
 *  Assessment task. Who does it is picked when scheduling (any caretaker, or
 *  the Owner), so it never blocks here. */
const recheckBlockReason = ({ assessment, latestId, archived = false, openTask }) => {
  if (!assessment || assessment.risk_level === "low") return "normal";
  if (assessment.undone_at || latestId !== assessment.id) return "notLatest";
  // Every active sow can be assessed, at any stage.
  if (archived) return "notAssessable";
  if (openTask) return "scheduled";
  return null;
};

/** Pure: the last allowed due date — weaning day for an After Farrowing sow,
 *  else null (no limit while in gestation). */
// No last day any more: she can be assessed at every stage (kept for the
// apps, which still read `lastDay`).
const recheckLastDay = () => null;

/** Pure: why `dueDate` can't be the recheck's date, or null. */
const recheckDateError = (dueDate, today = manilaToday()) => {
  if (typeof dueDate !== "string" || !DATE_RE.test(dueDate) || Number.isNaN(Date.parse(dueDate))) {
    return "dueDate must be in YYYY-MM-DD format.";
  }
  if (dueDate < today) return "The recheck date can't be in the past.";
  return null;
};

// Everything the rules need, loaded for one assessment row.
const loadContext = async (assessment) => {
  const [{ rows: latestRows }, archived, { rows: openRows }] = await Promise.all([
    pool.query(
      `SELECT id FROM health_assessments
       WHERE sow_id = $1 AND undone_at IS NULL
       ORDER BY assessment_date DESC, created_at DESC LIMIT 1`,
      [assessment.sow_id]
    ),
    stageLoader.loadSowArchived(assessment.sow_id),
    pool.query(
      `SELECT t.id, t.title, t.due_date::text AS due_date, t.due_time, t.assigned_to, t.created_at
       FROM tasks t
       WHERE t.sow_id = $1 AND t.action = $2 AND t.completed = false
       ORDER BY t.due_date, t.due_time LIMIT 1`,
      [assessment.sow_id, HEALTH_ASSESSMENT_ACTION]
    ),
  ]);
  return {
    latestId: latestRows[0]?.id ?? null,
    archived,
    openTask: openRows[0] ?? null,
  };
};

const caretakerName = async (caretakerId) => {
  if (!caretakerId) return null;
  const { rows } = await pool.query(
    `SELECT u.display_name, u.email FROM caretakers c LEFT JOIN users u ON u.uid = c.caretaker_uid
     WHERE c.id = $1`,
    [caretakerId]
  );
  return rows[0]?.display_name || rows[0]?.email || null;
};

/** The farm's active caretakers, for "Who will do it?". */
const activeCaretakers = async (farmId) => {
  const { rows } = await pool.query(
    `SELECT c.id, COALESCE(u.display_name, split_part(c.email, '@', 1)) AS name
     FROM caretakers c LEFT JOIN users u ON u.uid = c.caretaker_uid
     WHERE c.farm_id = $1 AND c.status = 'active' ORDER BY name`,
    [farmId]
  );
  return rows.map((r) => ({ id: r.id, name: r.name || "" }));
};

const serializeRecheck = async (task) =>
  task
    ? {
        taskId: task.id,
        title: task.title || "",
        dueDate: task.due_date,
        dueTime: task.due_time || "09:00",
        assignedTo: task.assigned_to ?? null,
        assigneeName: await caretakerName(task.assigned_to),
      }
    : null;

// What the View Assessment modal shows: the open recheck, or whether one can
// be scheduled (and until when), and who can do it. The Owner can always take
// it themself — even when the sow has no caretaker.
const describe = async (assessment, { forOwner }) => {
  const context = await loadContext(assessment);
  const reason = recheckBlockReason({ assessment, ...context });
  return {
    recheck: await serializeRecheck(context.openTask),
    canSchedule: reason === null,
    reason,
    lastDay: recheckLastDay(),
    today: manilaToday(),
    // Who can do it: the Owner picks any active caretaker (or Me).
    caretakers: forOwner ? await activeCaretakers(assessment.farm_id) : [],
    caretakerName: null,
    canAssignToMe: forOwner,
  };
};

const loadAssessment = async (id) => {
  const { rows } = await pool.query(`SELECT ${ASSESSMENT_COLUMNS} FROM health_assessments WHERE id = $1`, [id]);
  return rows[0] ?? null;
};

// Owner: an assessment of the active farm. Caretaker: of a sow of their farm.
const resolveOwner = async (req) => {
  const assessment = await loadAssessment(req.params.id);
  if (!assessment || assessment.farm_id !== req.farmId || assessment.owner_id !== req.user.uid) return null;
  return { assessment, forOwner: true };
};

const resolveCaretaker = async (req) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;
  const assessment = await loadAssessment(req.params.id);
  if (!assessment || assessment.farm_id !== caretaker.farm_id) return null;
  const { rows } = await pool.query(`SELECT farm_id, archived FROM sows WHERE id = $1`, [assessment.sow_id]);
  if (!canSubmitHealthAssessment(rows[0] || null, caretaker)) return null;
  return { assessment, caretaker, forOwner: false };
};

const getRecheck = (resolve) => async (req, res) => {
  try {
    const found = await resolve(req);
    if (!found) return res.status(404).json({ success: false, message: "Assessment not found." });
    res.json({ success: true, ...(await describe(found.assessment, found)) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load the recheck." });
  }
};

const scheduleRecheck = (resolve) => async (req, res) => {
  try {
    const found = await resolve(req);
    if (!found) return res.status(404).json({ success: false, message: "Assessment not found." });
    const { assessment, caretaker } = found;
    const body = req.body || {};

    const context = await loadContext(assessment);
    // Who does it: a caretaker's own is theirs; the Owner picks "me" or any
    // active caretaker of the farm.
    const forMe = !caretaker && body.assignTo === "me";
    let assignee = caretaker ? caretaker.id : null;
    if (!caretaker && !forMe) {
      const picked = typeof body.assignTo === "string" ? body.assignTo : "";
      const { rows: pickedRows } = picked
        ? await pool.query(`SELECT id FROM caretakers WHERE id = $1 AND farm_id = $2 AND status = 'active'`, [
            picked,
            assessment.farm_id,
          ])
        : { rows: [] };
      if (!pickedRows[0]) {
        return res.status(400).json({ success: false, reason: "noCaretaker", message: REASON_MESSAGES.noCaretaker });
      }
      assignee = pickedRows[0].id;
    }
    const reason = recheckBlockReason({ assessment, ...context });
    if (reason) {
      return res.status(reason === "scheduled" ? 409 : 400).json({
        success: false,
        reason,
        message: REASON_MESSAGES[reason],
        recheck: await serializeRecheck(context.openTask),
      });
    }
    const dateError = recheckDateError(body.dueDate);
    if (dateError) return res.status(400).json({ success: false, message: dateError });
    const dueTime = typeof body.dueTime === "string" && TIME_RE.test(body.dueTime) ? body.dueTime : "08:00";
    const title =
      (typeof body.title === "string" && body.title.trim().slice(0, MAX_TITLE)) ||
      `Health Assessment Recheck - ${assessment.sow_number}`;
    const description =
      typeof body.description === "string" ? body.description.trim().slice(0, MAX_DESCRIPTION) : "";

    const { rows } = await pool.query(
      `INSERT INTO tasks (
         farm_id, owner_id, sow_id, assigned_to, created_by, title, description, category,
         due_date, due_time, completed, action
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,$11)
       RETURNING id, title, due_date::text AS due_date, due_time, assigned_to`,
      [
        assessment.farm_id,
        assessment.owner_id,
        assessment.sow_id,
        forMe ? null : assignee,
        req.user.uid,
        title,
        description,
        HEALTH_MONITORING_CATEGORY,
        body.dueDate,
        dueTime,
        HEALTH_ASSESSMENT_ACTION,
      ]
    );
    const saved = rows[0];

    // Same notices as any task: the Owner's goes to the caretaker; the
    // caretaker's own tells the Owner. Never blocks the response.
    try {
      if (forMe) {
        // The Owner's own reminder — nobody else to tell.
      } else if (caretaker) {
        await tasks.notifyOwner(assessment.owner_id, assessment.farm_id, "taskCreated", {
          caretakerName: tasks.actingCaretakerName(req),
          taskTitle: title,
          sowId: assessment.sow_id,
          taskId: saved.id,
          taskCategory: "health-monitoring",
          taskAction: "health_assessment",
        });
      } else {
        await tasks.notifyCaretaker(assignee, assessment.farm_id, "taskAssigned", {
          taskId: saved.id,
          taskTitle: title,
          sowId: assessment.sow_id,
          taskCategory: "health-monitoring",
          taskAction: "health_assessment",
        });
      }
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.status(201).json({ success: true, recheck: await serializeRecheck(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to schedule the recheck." });
  }
};

module.exports = {
  getRecheck: getRecheck(resolveOwner),
  getMyRecheck: getRecheck(resolveCaretaker),
  scheduleRecheck: scheduleRecheck(resolveOwner),
  // The Owner plans her next check — a caretaker only sees it.
  scheduleMyRecheck: (req, res) =>
    res.status(403).json({
      success: false,
      reason: "ownerPlans",
      message: "The Owner plans her next check.",
    }),
  // exported for unit tests (pure functions — no database call)
  recheckBlockReason,
  recheckLastDay,
  recheckDateError,
};
