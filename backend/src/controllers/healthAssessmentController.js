const { pool } = require("../config/postgres");
const {
  ASSESSMENT_FIELDS,
  calculateAssessmentRisk,
} = require("../utils/assessment");
const { findMyActiveCaretaker, canSubmitHealthAssessment } = require("../utils/caretakerAccess");
const { recordHealthActivity } = require("../utils/healthActivity");
const { isHealthAssessmentTask } = require("../utils/healthAssessmentTasks");
const {
  assessableStage,
  V1_NOT_ASSESSABLE_MESSAGE: NOT_ASSESSABLE_MESSAGE,
  NOT_ASSESSABLE_MESSAGE: ARCHIVED_MESSAGE,
  stageLoader,
  resolveAssessmentStage,
} = require("../utils/assessmentStage");
const {
  V2_FIELDS,
  V2_LISTS,
  RECOMMENDATIONS: V2_RECOMMENDATIONS,
  NOT_IMPROVING_WINDOW_DAYS,
  validateV2Answers,
  v2CodesFor,
  v1CodesFor,
  stageContext,
  softSignsFor,
  evaluateV2,
  tipsFor,
} = require("../utils/assessmentRules");
// Task notifications live in taskController — loaded lazily to keep the
// require graph acyclic.
const notifyTaskCaretaker = (...args) => require("./taskController").notifyCaretaker(...args);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FIELD_KEYS = Object.keys(ASSESSMENT_FIELDS);
// camelCase API field -> snake_case PostgreSQL column.
const FIELD_COLUMNS = {
  appetite: "appetite",
  activityLevel: "activity_level",
  movement: "movement",
  physicalCondition: "physical_condition",
  behavior: "behavior",
  otherSigns: "other_signs",
};
const MAX_PHOTOS = 5;
// photos are base64 data URLs stored inline in a TEXT[] column (unchanged
// representation — see requirement #14). Same size guard as before, now
// sized against the column rather than a ~1 MiB Firestore document.
const MAX_PHOTOS_BYTES = 900_000;
const MS_PER_DAY = 86_400_000;

const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

// Columns selected on every read — assessment_date is cast to text so it
// always comes back as a plain "YYYY-MM-DD" string, independent of
// node-postgres's DATE type parsing.
const SELECT_COLUMNS = `id, farm_id, owner_id, breeding_id, sow_id, submitted_by, sow_number,
  submitted_by_name, assessment_date::text AS assessment_date, gestation_day, appetite,
  activity_level, movement, physical_condition, behavior, other_signs, notes, action_taken,
  action_taken_by, action_taken_at, photos, risk_level, risk_indicators, recommendation, created_at,
  updated_at, task_id, undone_at, undone_by_name, action_taken_by_uid,
  form_version, stage, water_intake, breathing, body_condition, body_signs, pregnancy_signs, udder_signs,
  manure, temperature_c, not_improving,
  (SELECT fb.farrowing_date::text FROM breedings fb WHERE fb.id = health_assessments.breeding_id) AS cycle_farrowing_date`;

// Lists (Health page, histories) send each assessment's photo COUNT, not the
// photos: they are base64 images stored inline — the heaviest part of a row.
// One assessment's photos load when it's viewed (GET /:id/photos).
const LIST_COLUMNS = SELECT_COLUMNS.replace("photos,", "cardinality(photos) AS photo_count,");

// Runs `fn(client)` inside BEGIN/COMMIT, rolling back and rethrowing on any
// failure — same helper as breedingController.js/caretakerController.js. An
// assessment save + its task completion + its history entry commit together,
// or not at all.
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

// A row belongs to the request's active farm.
const inFarm = (row, req) =>
  row && row.farm_id === req.farmId && row.owner_id === req.user.uid;

// Pure: assessments already scoped to one farm, filtered to only those
// belonging to a sow in `mySowIds`. No longer used internally by
// getMyHealthAssessments (the SQL query below filters directly), but kept
// exported — myHomeEndpoints.test.js (shared across sow/breeding/
// health-assessment controllers) still tests it.
const filterMyAssessments = (assessments, mySowIds) =>
  assessments.filter((a) => mySowIds.has(a.sowId));

// Pure: true when `caretaker` may create/update a health assessment for the
// sow behind `breedingRow`/`sowRow` — same farm, AND the shared
// caretakerAccess.canSubmitHealthAssessment rule (sow assignment alone — this
// authorization is UNCHANGED by the Phase 1 Caretaker Access redesign; only
// Farrowing gained a separate permission, Health Assessment deliberately did
// not). Exported for unit tests.
const isAssessableByCaretaker = (breedingRow, sowRow, caretaker) =>
  Boolean(breedingRow) &&
  Boolean(caretaker) &&
  breedingRow.farm_id === caretaker.farm_id &&
  canSubmitHealthAssessment(sowRow, caretaker);

// Resolves the caller's active caretaker relationship and verifies a single
// breeding both belongs to their farm and is for a sow assigned to them.
// Returns { caretaker, breeding } on success or null (caller responds 404).
const resolveMyAssessableBreeding = async (req, breedingId) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;

  const { rows: breedingRows } = await pool.query(
    `SELECT id, sow_id, sow_number, breeding_date::text AS breeding_date, completed,
            pregnancy_status, farm_id, owner_id
     FROM breedings WHERE id = $1`,
    [breedingId]
  );
  const breeding = breedingRows[0];
  if (!breeding) return null;

  const { rows: sowRows } = await pool.query(`SELECT assigned_to FROM sows WHERE id = $1`, [
    breeding.sow_id,
  ]);
  const sowRow = sowRows[0] || null;

  if (!isAssessableByCaretaker(breeding, sowRow, caretaker)) return null;
  return { caretaker, breeding };
};

// Resolves the caller's active caretaker relationship and verifies a single
// existing health assessment both belongs to their farm and is for a sow
// assigned to them. Returns { caretaker, current } on success or null.
const resolveMyOwnedAssessment = async (req, assessmentId) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;

  const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM health_assessments WHERE id = $1`, [
    assessmentId,
  ]);
  const current = rows[0];
  if (!current || current.farm_id !== caretaker.farm_id) return null;

  const { rows: sowRows } = await pool.query(`SELECT assigned_to FROM sows WHERE id = $1`, [
    current.sow_id,
  ]);
  const sowRow = sowRows[0] || null;
  if (!canSubmitHealthAssessment(sowRow, caretaker)) return null;

  return { caretaker, current };
};

// Fetch a health assessment and confirm it belongs to the request's active farm.
const getOwned = async (id, req) => {
  const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM health_assessments WHERE id = $1`, [
    id,
  ]);
  const row = rows[0];
  if (!row || !inFarm(row, req)) return null;
  return row;
};

// ── Owner-notify-on-Caretaker-action ─────────────────────────────────────
// One-shot action-event notification for the Owner. notificationController.js
// is now PostgreSQL-only for notification storage, so this writes to the
// same notifications table it reads. No event_key: a one-shot action-event.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a submitted health assessment. Exported
 *  for tests. */
const buildOwnerNotification = (type, fields) => {
  if (type !== "healthAssessmentCreated" && type !== "healthAssessmentUpdated") return null;
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: fields.breedingId ?? null,
    healthAssessmentId: fields.healthAssessmentId ?? null,
    // Set when the assessment completed a Health Assessment task — the ONE
    // Owner notification for that integrated completion (no separate
    // taskCompleted is sent).
    taskId: fields.taskId ?? null,
    data: {
      caretakerName: fields.caretakerName || "",
      sowNumber: fields.sowNumber || "",
      riskLevel: fields.riskLevel || "",
      ...(fields.taskTitle ? { taskTitle: fields.taskTitle } : {}),
      // A caretaker wrote what was done (only that changed): say what.
      ...(fields.actionTaken ? { actionTaken: fields.actionTaken } : {}),
    },
  };
};

const notifyOwner = async (ownerId, farmId, type, fields) => {
  const notification = buildOwnerNotification(type, fields);
  if (!notification) return;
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

// ── Owner-creates-assessment-notifies-Caretaker ──────────────────────────
// One-shot action-event notification for the Caretaker assigned to the sow,
// written when the OWNER submits an assessment — the mirror of
// buildOwnerNotification above (Caretaker submits, Owner is notified).
// Deliberately separate from the existing sowAttention risk alert, which
// stays driven entirely by notificationController.js's own scheduler/poll
// re-evaluation, unchanged by this.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for an assessment the Owner submitted.
 *  Exported for tests. */
const buildCaretakerNotification = (type, fields) => {
  if (
    type !== "healthAssessmentCreatedByOwner" &&
    type !== "healthAssessmentUpdatedByOwner" &&
    type !== "healthAssessmentDeletedByOwner"
  ) {
    return null;
  }
  if (type === "healthAssessmentDeletedByOwner") {
    // The assessment row is already DELETEd by the time this notification is
    // created — healthAssessmentId's FK requires the referenced row to exist
    // AT INSERT TIME regardless of its ON DELETE SET NULL behavior (that
    // clause only governs existing references once a row is later deleted,
    // not a fresh insert pointing at an already-gone id) — same reasoning as
    // breedingController.js's breedingRemovedByOwner.
    return {
      type,
      sowId: fields.sowId ?? null,
      breedingId: fields.breedingId ?? null,
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: fields.sowNumber || "" },
    };
  }
  // healthAssessmentCreatedByOwner / healthAssessmentUpdatedByOwner — same shape.
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: fields.breedingId ?? null,
    taskId: null,
    healthAssessmentId: fields.healthAssessmentId ?? null,
    data: {
      sowNumber: fields.sowNumber || "",
      riskLevel: fields.riskLevel || "",
    },
  };
};

const notifyCaretaker = async (caretakerId, farmId, type, fields) => {
  const notification = buildCaretakerNotification(type, fields);
  if (!notification) return;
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

// Days from the cycle's farrowing to the assessment — set only for an
// After Farrowing assessment (made on or after the farrowing day).
const daysAfterFarrowingOf = (row) => {
  const farrowed = row.cycle_farrowing_date;
  const assessed = row.assessment_date;
  if (!farrowed || !assessed) return null;
  const days = Math.round((Date.parse(assessed) - Date.parse(String(farrowed).slice(0, 10))) / 86_400_000);
  return Number.isFinite(days) && days >= 0 ? days : null;
};

const actionByLabel = (req) => {
  const name = req.userProfile?.displayName || req.userProfile?.email || "Owner";
  const role = req.userProfile?.role || "Owner";
  return `${name} • ${role}`;
};

// Philippine-time calendar day (UTC+8), as a "YYYY-MM-DD" string and as the
// midnight epoch used for the gestation-day calculation.
const manilaToday = () => {
  const shifted = new Date(Date.now() + 8 * 3_600_000);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth();
  const d = shifted.getUTCDate();
  return {
    string: `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    midnightMs: Date.UTC(y, m, d),
  };
};

// Whole days elapsed since the breeding date, clamped to >= 0.
const gestationDayFor = (breedingDate, midnightMs) => {
  const start = Date.parse(`${breedingDate}T00:00:00Z`);
  if (Number.isNaN(start)) return 0;
  return Math.max(0, Math.floor((midnightMs - start) / MS_PER_DAY));
};

// Her stage when assessed: stored on v2 rows; derived for v1 rows (After
// Farrowing when made on/after the cycle's farrowing day, else In Gestation).
const stageOf = (row) => row.stage ?? (daysAfterFarrowingOf(row) !== null ? "lactating" : "gestation");

// The v2 answers of a row (camelCase, as the rules read them).
const v2AnswersOf = (row) => ({
  appetite: row.appetite,
  waterIntake: row.water_intake,
  activityLevel: row.activity_level,
  movement: row.movement,
  breathing: row.breathing ?? [],
  bodyCondition: row.body_condition,
  bodySigns: row.body_signs ?? [],
  pregnancySigns: row.pregnancy_signs ?? [],
  udderSigns: row.udder_signs ?? [],
  manure: row.manure,
  behavior: row.behavior,
  temperatureC: row.temperature_c === null || row.temperature_c === undefined ? null : Number(row.temperature_c),
});

/** Pure: the warning-sign codes of any assessment row (v1 or v2). */
const codesForRow = (row) => (Number(row.form_version) === 2 ? v2CodesFor(v2AnswersOf(row)) : v1CodesFor(row));

/** Pure: what the apps need to explain the result — the sign codes (to
 *  translate), signs that can be normal for her stage, and practical tips.
 *  The main suggestion is chosen by the app from the level and the viewer's
 *  role. */
const adviceForRow = (row) => {
  const stage = stageOf(row);
  const codes = codesForRow(row);
  const daysAfterFarrowing = stage === "lactating" ? daysAfterFarrowingOf(row) : null;
  const context = stageContext({ stage, gestationDay: row.gestation_day, daysAfterFarrowing });
  const softCodes = Number(row.form_version) === 2 ? softSignsFor(codes, context) : [];
  const notImproving = Boolean(row.not_improving);
  return {
    codes,
    advice: {
      tips: tipsFor(codes, { softCodes, notImproving, ...context }),
      softCodes,
      nearFarrowing: context.nearFarrowing,
      earlyPostpartum: context.earlyPostpartum,
    },
  };
};

// Shape returned to clients — matches the HealthAssessment type in
// web/src/lib/types.ts.
const serializeAssessment = (row) => ({
  id: row.id,
  breedingId: row.breeding_id,
  sowId: row.sow_id,
  sowNumber: row.sow_number || "",
  assessmentDate: row.assessment_date,
  gestationDay: row.gestation_day ?? 0,
  appetite: row.appetite,
  activityLevel: row.activity_level,
  movement: row.movement,
  physicalCondition: row.physical_condition,
  behavior: row.behavior,
  otherSigns: row.other_signs,
  notes: row.notes ?? "",
  photos: Array.isArray(row.photos) ? row.photos : [],
  // How many photos it has — lists carry only this (photos load on view).
  photoCount: Array.isArray(row.photos) ? row.photos.length : Number(row.photo_count ?? 0),
  riskLevel: row.risk_level,
  riskIndicators: Array.isArray(row.risk_indicators) ? row.risk_indicators : [],
  recommendation: row.recommendation || "",
  actionTaken: row.action_taken || "",
  actionTakenBy: row.action_taken_by || "",
  // The account that saved Action Taken (null for older entries).
  actionTakenByUid: row.action_taken_by_uid ?? null,
  // Assessed after farrowing (until weaning): her day of lactation, else null.
  daysAfterFarrowing: stageOf(row) === "lactating" ? daysAfterFarrowingOf(row) : null,
  // When Action Taken was last saved (null: never, or before this was kept).
  actionTakenAt: toISO(row.action_taken_at),
  submittedBy: row.submitted_by,
  submittedByName: row.submitted_by_name || "",
  farmId: row.farm_id ?? null,
  ownerId: row.owner_id,
  createdAt: toISO(row.created_at),
  // The Health Assessment task this assessment completed, if any.
  taskId: row.task_id ?? null,
  // Current state: an undone assessment is no longer the sow's current one
  // (current-state lists never include it; History shows it, flagged).
  undone: Boolean(row.undone_at),
  undoneAt: toISO(row.undone_at),
  undoneByName: row.undone_by_name ?? null,
  // Health Assessment v2 (1 = the original six questions).
  formVersion: Number(row.form_version) === 2 ? 2 : 1,
  stage: stageOf(row),
  ...(Number(row.form_version) === 2
    ? {
        waterIntake: row.water_intake ?? null,
        breathing: row.breathing ?? [],
        bodyCondition: row.body_condition ?? null,
        bodySigns: row.body_signs ?? [],
        pregnancySigns: row.pregnancy_signs ?? [],
        udderSigns: row.udder_signs ?? [],
        manure: row.manure ?? null,
        temperatureC: v2AnswersOf(row).temperatureC,
      }
    : {}),
  notImproving: Boolean(row.not_improving),
  // Warning-sign codes (translated by the apps) + practical tips.
  indicatorCodes: adviceForRow(row).codes,
  advice: adviceForRow(row).advice,
});

// Validate one checklist answer against its allowed set.
const validField = (key, value) =>
  typeof value === "string" && ASSESSMENT_FIELDS[key].includes(value);

// Validate the optional photos payload. Returns { error } or { value }.
const parsePhotos = (raw) => {
  if (raw === undefined || raw === null) return { value: [] };
  if (!Array.isArray(raw)) {
    return { error: "photos must be an array of image data URLs." };
  }
  if (raw.length > MAX_PHOTOS) {
    return { error: `A maximum of ${MAX_PHOTOS} photos is allowed.` };
  }
  for (const item of raw) {
    if (typeof item !== "string" || !item.startsWith("data:image/")) {
      return { error: "Each photo must be an image data URL." };
    }
  }
  const bytes = Buffer.byteLength(JSON.stringify(raw), "utf8");
  if (bytes > MAX_PHOTOS_BYTES) {
    return {
      error: "The attached photos are too large. Remove one or use smaller images.",
    };
  }
  return { value: raw };
};

// GET /api/health-assessments
const listAssessments = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${LIST_COLUMNS} FROM health_assessments WHERE farm_id = $1 AND undone_at IS NULL
       ORDER BY assessment_date DESC, created_at DESC`,
      [req.farmId]
    );
    res.json({ success: true, assessments: rows.map(serializeAssessment) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load health assessments." });
  }
};

// GET /api/health-assessments/mine — Caretaker-only.
const getMyHealthAssessments = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    const { rows } = await pool.query(
      `SELECT ${LIST_COLUMNS} FROM health_assessments
       WHERE farm_id = $1 AND undone_at IS NULL
         AND sow_id IN (SELECT id FROM sows WHERE farm_id = $1 AND assigned_to = $2 AND NOT archived)
       ORDER BY assessment_date DESC, created_at DESC`,
      [caretaker.farm_id, caretaker.id]
    );

    res.json({ success: true, assessments: rows.map(serializeAssessment) });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to load your assigned health assessments.",
    });
  }
};

// Shared insert used by both createAssessment and createMyAssessment —
// `breeding` is a PostgreSQL breedings row, `submittedByName`/`ownerId`/
// `farmId` are resolved differently per caller (see each handler).
const insertAssessment = async (req, body, breeding, { ownerId, farmId, submittedByName, taskId = null }, db = pool) => {
  const form = {};
  for (const key of FIELD_KEYS) {
    if (!validField(key, body[key])) {
      return { error: { status: 400, message: `${key} must be one of: ${ASSESSMENT_FIELDS[key].join(", ")}.` } };
    }
    form[key] = body[key];
  }

  const photos = parsePhotos(body.photos);
  if (photos.error) {
    return { error: { status: 400, message: photos.error } };
  }

  const actionTaken = typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";
  const today = manilaToday();
  const risk = calculateAssessmentRisk(form);

  const { rows } = await db.query(
    `INSERT INTO health_assessments (
       farm_id, owner_id, breeding_id, sow_id, submitted_by, sow_number, submitted_by_name,
       assessment_date, gestation_day, appetite, activity_level, movement, physical_condition,
       behavior, other_signs, notes, action_taken, action_taken_by, photos, risk_level,
       risk_indicators, recommendation, task_id, action_taken_at, action_taken_by_uid
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,
       CASE WHEN $17 <> '' THEN now() END, $24)
     RETURNING ${SELECT_COLUMNS}`,
    [
      farmId,
      ownerId,
      breeding.id,
      breeding.sow_id,
      req.user.uid,
      breeding.sow_number || "",
      submittedByName,
      today.string,
      gestationDayFor(breeding.breeding_date, today.midnightMs),
      form.appetite,
      form.activityLevel,
      form.movement,
      form.physicalCondition,
      form.behavior,
      form.otherSigns,
      typeof body.notes === "string" ? body.notes.trim() : "",
      actionTaken,
      actionTaken ? actionByLabel(req) : "",
      photos.value,
      risk.riskLevel,
      risk.riskIndicators,
      risk.recommendation,
      taskId,
      actionTaken ? req.user.uid : null,
    ]
  );

  return { row: rows[0], risk };
};

// ── Health Assessment v2 ───────────────────────────────────────────────
// Any active sow, at any stage: POST { formVersion: 2, sowId, …answers }.
// Her stage (and the cycle the assessment belongs to) is decided here, never
// by the client; the rules (utils/assessmentRules.js) decide the result.

/** Pure: the v2 answers from a request body (lists default to none). The
 *  dropped questions (water, manure, breathing, temperature) are never
 *  taken from a request. */
const v2AnswersFrom = (body) => {
  const answers = {};
  for (const key of Object.keys(V2_FIELDS)) answers[key] = body[key];
  for (const key of Object.keys(V2_LISTS)) answers[key] = body[key] === undefined ? [] : body[key];
  answers.waterIntake = null;
  answers.manure = null;
  answers.breathing = [];
  answers.temperatureC = null;
  return answers;
};

// Her previous current assessment from the last 14 days (for "not
// improving"), as sign codes.
const previousCodesFor = async (sowId, today, excludeId = null, db = pool) => {
  const { rows } = await db.query(
    `SELECT ${SELECT_COLUMNS} FROM health_assessments
     WHERE sow_id = $1 AND undone_at IS NULL AND ($3::text IS NULL OR id <> $3)
       AND assessment_date >= ($2::date - $4::int)
     ORDER BY assessment_date DESC, created_at DESC LIMIT 1`,
    [sowId, today, excludeId, NOT_IMPROVING_WINDOW_DAYS]
  );
  return rows[0] ? codesForRow(rows[0]) : [];
};

const daysBetweenIso = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${String(from).slice(0, 10)}T00:00:00Z`)) / MS_PER_DAY);

const insertAssessmentV2 = async (req, target, answers, risk, { submittedByName, taskId }, db) => {
  const actionTaken = typeof req.body?.actionTaken === "string" ? req.body.actionTaken.trim() : "";
  const notes = typeof req.body?.notes === "string" ? req.body.notes.trim() : "";
  const { rows } = await db.query(
    `INSERT INTO health_assessments (
       farm_id, owner_id, breeding_id, sow_id, submitted_by, sow_number, submitted_by_name,
       assessment_date, gestation_day, appetite, activity_level, movement, physical_condition,
       behavior, other_signs, notes, action_taken, action_taken_by, photos, risk_level,
       risk_indicators, recommendation, task_id, action_taken_at, action_taken_by_uid,
       form_version, stage, water_intake, breathing, body_condition, body_signs, pregnancy_signs,
       udder_signs, manure, temperature_c, not_improving
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NULL,$13,NULL,$14,$15,$16,$17,$18,$19,$20,$21,
       CASE WHEN $15 <> '' THEN now() END, $22,
       2,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32)
     RETURNING ${SELECT_COLUMNS}`,
    [
      target.farmId,
      target.ownerId,
      target.breeding?.id ?? null,
      target.sowId,
      req.user.uid,
      target.sowNumber,
      submittedByName,
      target.today,
      target.gestationDay,
      answers.appetite,
      answers.activityLevel,
      answers.movement,
      answers.behavior,
      notes,
      actionTaken,
      actionTaken ? actionByLabel(req) : "",
      target.photos,
      risk.riskLevel,
      risk.riskIndicators,
      V2_RECOMMENDATIONS[risk.riskLevel],
      taskId,
      actionTaken ? req.user.uid : null,
      target.stage,
      answers.waterIntake,
      answers.breathing,
      answers.bodyCondition,
      answers.bodySigns,
      answers.pregnancySigns,
      answers.udderSigns,
      answers.manure,
      answers.temperatureC,
      risk.notImproving,
    ]
  );
  return rows[0];
};

// POST (Owner or Caretaker) with formVersion 2.
const createAssessmentV2 = async (req, res, caretaker = null) => {
  const body = req.body || {};
  if (!body.sowId || typeof body.sowId !== "string") {
    return res.status(400).json({ success: false, message: "sowId is required." });
  }
  const { rows: sowRows } = await pool.query(
    `SELECT id, farm_id, owner_id, tag_id, assigned_to, archived FROM sows WHERE id = $1`,
    [body.sowId]
  );
  const sow = sowRows[0];
  const allowed = caretaker
    ? Boolean(sow) && sow.farm_id === caretaker.farm_id && canSubmitHealthAssessment(sow, caretaker)
    : Boolean(sow) && inFarm(sow, req);
  if (!allowed) return res.status(404).json({ success: false, message: "Sow not found." });
  if (sow.archived) return res.status(409).json({ success: false, message: ARCHIVED_MESSAGE });

  const today = manilaToday();
  const { stage, breeding } = resolveAssessmentStage(await stageLoader.loadSowBreedings(sow.id), today.string);
  const answers = v2AnswersFrom(body);
  const invalid = validateV2Answers(answers, stage);
  if (invalid) return res.status(400).json({ success: false, message: invalid });
  const photos = parsePhotos(body.photos);
  if (photos.error) return res.status(400).json({ success: false, message: photos.error });

  const gestationDay = breeding && stage !== "open" ? gestationDayFor(breeding.breeding_date, today.midnightMs) : 0;
  const daysAfterFarrowing =
    stage === "lactating" && breeding?.farrowing_date ? daysBetweenIso(breeding.farrowing_date, today.string) : null;

  // Opened from a Health Assessment task: the submission completes it.
  const taskId = typeof body.taskId === "string" && body.taskId ? body.taskId : null;
  let task = null;
  if (taskId) {
    const { rows: taskRows } = await pool.query(
      `SELECT id, farm_id, sow_id, assigned_to, title, completed, action FROM tasks WHERE id = $1`,
      [taskId]
    );
    task = taskRows[0];
    const mine = caretaker ? task?.assigned_to === caretaker.id : true;
    if (!task || task.farm_id !== sow.farm_id || !isHealthAssessmentTask(task) || !mine) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    if (task.sow_id !== sow.id) {
      return res.status(400).json({ success: false, message: "This task is for a different sow." });
    }
    if (task.completed) {
      return res.status(409).json({ success: false, message: "This task is already completed." });
    }
  }

  const submittedByName =
    req.userProfile?.displayName || req.userProfile?.email || (caretaker ? "Caretaker" : "Owner");
  const target = {
    farmId: sow.farm_id,
    ownerId: sow.owner_id,
    sowId: sow.id,
    sowNumber: sow.tag_id || "",
    breeding,
    stage,
    today: today.string,
    gestationDay,
    photos: photos.value,
  };

  const row = await withTransaction(async (client) => {
    const previousCodes = await previousCodesFor(sow.id, today.string, null, client);
    const risk = evaluateV2({ answers, stage, gestationDay, daysAfterFarrowing, previousCodes });
    const inserted = await insertAssessmentV2(req, target, answers, risk, { submittedByName, taskId }, client);
    if (task) {
      // Caretaker: completed_by = them. Owner: NULL (the tasks convention for
      // the Owner's own completion — they can undo it).
      const { rowCount } = await client.query(
        `UPDATE tasks SET completed = true, completed_at = now(), completed_by = $2, updated_at = now()
         WHERE id = $1 AND NOT completed`,
        [task.id, caretaker ? req.user.uid : null]
      );
      if (rowCount === 0) throw Object.assign(new Error("task already completed"), { status: 409 });
    }
    await recordHealthActivity(client, {
      farmId: sow.farm_id,
      ownerId: sow.owner_id,
      sowId: sow.id,
      assessmentId: inserted.id,
      taskId,
      ...(caretaker ? { caretakerId: caretaker.id } : {}),
      actorUid: req.user.uid,
      actorName: submittedByName,
      action: "completed",
      sowNumber: target.sowNumber,
      riskLevel: inserted.risk_level,
    });
    return inserted;
  });

  // Notices — never block the response.
  try {
    if (caretaker) {
      await notifyOwner(sow.owner_id, sow.farm_id, "healthAssessmentCreated", {
        caretakerName: submittedByName,
        sowId: sow.id,
        breedingId: breeding?.id ?? null,
        healthAssessmentId: row.id,
        sowNumber: target.sowNumber,
        riskLevel: row.risk_level,
        taskId,
        taskTitle: task?.title,
      });
    } else {
      if (task?.assigned_to) {
        await notifyTaskCaretaker(task.assigned_to, task.farm_id, "taskCompletedByOwner", {
          taskTitle: task.title,
          sowId: task.sow_id,
          taskId: task.id,
          viaAssessment: true,
          sowNumber: target.sowNumber,
        });
      }
      if (sow.assigned_to && sow.assigned_to !== task?.assigned_to) {
        await notifyCaretaker(sow.assigned_to, sow.farm_id, "healthAssessmentCreatedByOwner", {
          sowId: sow.id,
          breedingId: breeding?.id ?? null,
          healthAssessmentId: row.id,
          sowNumber: target.sowNumber,
          riskLevel: row.risk_level,
        });
      }
    }
  } catch (notifyError) {
    console.error(notifyError);
  }

  res.status(201).json({ success: true, assessment: serializeAssessment(row), completedTaskId: taskId });
};

// Action Taken is optional on submission (an assessment — and its task —
// completes without it); it's recorded/edited afterwards from View Assessment
// through PATCH, which stamps action_taken_at and records "Action Taken
// Updated". An Action Taken sent with the submission is still saved.

// POST /api/health-assessments — record a new assessment against an active
// (confirmed, not completed) breeding owned by the caller. sowId, sowNumber,
// gestationDay, assessmentDate and the risk result are all derived server-side.
const createAssessment = async (req, res) => {
  try {
    const body = req.body || {};
    if (body.formVersion === 2) return await createAssessmentV2(req, res);
    if (!body.breedingId || typeof body.breedingId !== "string") {
      return res.status(400).json({ success: false, message: "breedingId is required." });
    }

    const { rows: breedingRows } = await pool.query(
      `SELECT id, sow_id, sow_number, breeding_date::text AS breeding_date, completed,
              pregnancy_status, farm_id, owner_id
       FROM breedings WHERE id = $1`,
      [body.breedingId]
    );
    const breeding = breedingRows[0];
    if (!breeding || !inFarm(breeding, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    // In Gestation (confirmed), or After Farrowing until weaning.
    if (!(await assessableStage(breeding))) {
      return res.status(409).json({
        success: false,
        message: breeding.completed ? NOT_ASSESSABLE_MESSAGE : "Health assessments are only for confirmed gestations.",
      });
    }

    // Opened from a Health Assessment task ("Do Assessment"): the Owner's
    // submission IS that task's completion, same as the caretaker's — one
    // transaction, so a task is never "done" without its assessment.
    const taskId = typeof body.taskId === "string" && body.taskId ? body.taskId : null;
    let task = null;
    if (taskId) {
      const { rows: taskRows } = await pool.query(
        `SELECT id, farm_id, sow_id, assigned_to, title, completed, action FROM tasks WHERE id = $1`,
        [taskId]
      );
      task = taskRows[0];
      if (!task || task.farm_id !== (breeding.farm_id ?? req.farmId) || !isHealthAssessmentTask(task)) {
        return res.status(404).json({ success: false, message: "Task not found." });
      }
      if (task.sow_id !== breeding.sow_id) {
        return res.status(400).json({ success: false, message: "This task is for a different sow." });
      }
      if (task.completed) {
        return res.status(409).json({ success: false, message: "This task is already completed." });
      }
    }

    const ownerName = req.userProfile?.displayName || req.userProfile?.email || "Owner";
    const { error, row, risk } = await withTransaction(async (client) => {
      const inserted = await insertAssessment(
        req,
        body,
        breeding,
        { ownerId: req.user.uid, farmId: breeding.farm_id ?? req.farmId, submittedByName: ownerName, taskId },
        client
      );
      if (inserted.error) return inserted;
      if (task) {
        // completed_by NULL = completed by the Owner (the tasks convention —
        // see taskController.resolveCompletedByIdentity), so it shows as the
        // Owner's and the Owner can undo it.
        const { rowCount } = await client.query(
          `UPDATE tasks SET completed = true, completed_at = now(), completed_by = NULL, updated_at = now()
           WHERE id = $1 AND NOT completed`,
          [task.id]
        );
        // Lost a race (completed meanwhile) — roll the assessment back too.
        if (rowCount === 0) {
          throw Object.assign(new Error("task already completed"), { status: 409 });
        }
      }
      await recordHealthActivity(client, {
        farmId: inserted.row.farm_id,
        ownerId: inserted.row.owner_id,
        sowId: inserted.row.sow_id,
        assessmentId: inserted.row.id,
        taskId,
        actorUid: req.user.uid,
        actorName: ownerName,
        action: "completed",
        sowNumber: inserted.row.sow_number,
        riskLevel: inserted.risk.riskLevel,
      });
      return inserted;
    });
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    // The task's caretaker: "the Owner completed your task" (so they don't do
    // it twice) — instead of the plain assessment notice.
    if (task?.assigned_to) {
      try {
        await notifyTaskCaretaker(task.assigned_to, task.farm_id, "taskCompletedByOwner", {
          taskTitle: task.title,
          sowId: task.sow_id,
          taskId: task.id,
          viaAssessment: true,
          sowNumber: breeding.sow_number || "",
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    // Notify the sow's assigned Caretaker, if any. Never blocks the Owner's
    // own response if it fails, and never fires when there is no assigned
    // Caretaker to notify.
    try {
      const { rows: sowRows } = await pool.query(`SELECT assigned_to FROM sows WHERE id = $1`, [
        breeding.sow_id,
      ]);
      const assignedTo = sowRows[0]?.assigned_to ?? null;
      if (assignedTo && assignedTo !== task?.assigned_to) {
        await notifyCaretaker(assignedTo, breeding.farm_id ?? req.farmId, "healthAssessmentCreatedByOwner", {
          sowId: breeding.sow_id,
          breedingId: body.breedingId,
          healthAssessmentId: row.id,
          sowNumber: breeding.sow_number || "",
          riskLevel: risk.riskLevel,
        });
      }
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.status(201).json({ success: true, assessment: serializeAssessment(row), completedTaskId: taskId });
  } catch (error) {
    if (error && error.status === 409) {
      return res.status(409).json({ success: false, message: "This task is already completed." });
    }
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save health assessment." });
  }
};

// POST /api/health-assessments/mine — Caretaker-only. Identical validation
// and risk calculation to createAssessment via the shared insertAssessment.
// ownerId/farmId are inherited from the breeding so the assessment stays
// visible/editable through the Owner's existing farm-scoped checks exactly
// as if the Owner had recorded it themselves.
const createMyAssessment = async (req, res) => {
  try {
    const body = req.body || {};
    if (body.formVersion === 2) {
      const caretaker = await findMyActiveCaretaker(req.user.uid);
      if (!caretaker) return res.status(404).json({ success: false, message: "Sow not found." });
      return await createAssessmentV2(req, res, caretaker);
    }
    if (!body.breedingId || typeof body.breedingId !== "string") {
      return res.status(400).json({ success: false, message: "breedingId is required." });
    }

    const resolved = await resolveMyAssessableBreeding(req, body.breedingId);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    const { breeding } = resolved;

    // In Gestation (confirmed), or After Farrowing until weaning.
    if (!(await assessableStage(breeding))) {
      return res.status(409).json({
        success: false,
        message: breeding.completed ? NOT_ASSESSABLE_MESSAGE : "Health assessments are only for confirmed gestations.",
      });
    }

    const { caretaker } = resolved;
    const submittedByName = req.userProfile?.displayName || req.userProfile?.email || "Caretaker";

    // Opened from a Health Assessment task: the submission IS that task's
    // completion. Only the task's own assignee, for the task's own sow, while
    // still pending (the sow-assignment check already passed above).
    const taskId = typeof body.taskId === "string" && body.taskId ? body.taskId : null;
    let task = null;
    if (taskId) {
      const { rows: taskRows } = await pool.query(
        `SELECT id, farm_id, sow_id, assigned_to, title, completed, action FROM tasks WHERE id = $1`,
        [taskId]
      );
      task = taskRows[0];
      if (
        !task ||
        task.farm_id !== caretaker.farm_id ||
        !isHealthAssessmentTask(task) ||
        task.assigned_to !== caretaker.id
      ) {
        return res.status(404).json({ success: false, message: "Task not found." });
      }
      if (task.sow_id !== breeding.sow_id) {
        return res.status(400).json({ success: false, message: "This task is for a different sow." });
      }
      if (task.completed) {
        return res.status(409).json({ success: false, message: "This task is already completed." });
      }
    }

    // ONE transaction: save the assessment (linked to the task), complete
    // the task (completed_by = this caretaker, completed_at = now — created_at
    // and the due date are never touched), and append the history entry. If
    // any step fails nothing is saved: no half-completed state.
    const outcome = await withTransaction(async (client) => {
      const inserted = await insertAssessment(
        req,
        body,
        breeding,
        { ownerId: breeding.owner_id, farmId: breeding.farm_id, submittedByName, taskId },
        client
      );
      if (inserted.error) return inserted;

      if (task) {
        const { rowCount } = await client.query(
          `UPDATE tasks SET completed = true, completed_at = now(), completed_by = $2, updated_at = now()
           WHERE id = $1 AND NOT completed`,
          [task.id, req.user.uid]
        );
        // Lost a race (completed meanwhile) — roll the assessment back too.
        if (rowCount === 0) {
          throw Object.assign(new Error("task already completed"), { status: 409 });
        }
      }

      await recordHealthActivity(client, {
        farmId: breeding.farm_id,
        ownerId: breeding.owner_id,
        sowId: breeding.sow_id,
        assessmentId: inserted.row.id,
        taskId,
        caretakerId: caretaker.id,
        actorUid: req.user.uid,
        actorName: submittedByName,
        action: "completed",
        sowNumber: breeding.sow_number || "",
        riskLevel: inserted.risk.riskLevel,
      });
      return inserted;
    });
    if (outcome.error) {
      return res.status(outcome.error.status).json({ success: false, message: outcome.error.message });
    }
    const { row, risk } = outcome;

    // Notify the Owner — exactly ONE notification per save. For a task's
    // completion it carries the task (taskId/taskTitle) so it also stands in
    // for the task-completed alert; no separate taskCompleted is sent.
    // Never blocks the caretaker's own submit response if it fails.
    try {
      await notifyOwner(breeding.owner_id, breeding.farm_id, "healthAssessmentCreated", {
        caretakerName: submittedByName,
        sowId: breeding.sow_id,
        breedingId: body.breedingId,
        healthAssessmentId: row.id,
        sowNumber: breeding.sow_number || "",
        riskLevel: risk.riskLevel,
        taskId,
        taskTitle: task?.title,
      });
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.status(201).json({
      success: true,
      assessment: serializeAssessment(row),
      completedTaskId: taskId,
    });
  } catch (error) {
    if (error && error.status === 409) {
      return res.status(409).json({ success: false, message: "This task is already completed." });
    }
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save health assessment." });
  }
};

// Pure: true when `body`'s changes to an existing assessment (`current`, a
// PostgreSQL row) would materially affect what the OTHER party sees — any of
// the six checklist fields (appetite/activityLevel/movement/
// physicalCondition/behavior/otherSigns — the only inputs calculateAssessmentRisk
// reads, so this also covers every riskLevel/recommendation change) or
// actionTaken actually changing value. notes/photos are deliberately
// excluded — administrative/freeform annotations, not a health finding.
// Exported for tests.
const isMeaningfulAssessmentChange = (body, current) => {
  const fieldChanged = FIELD_KEYS.some((key) => {
    if (body[key] === undefined) return false;
    return body[key] !== current[FIELD_COLUMNS[key]];
  });
  if (fieldChanged) return true;
  const v2Changed = ["bodyCondition", "bodySigns", "pregnancySigns", "udderSigns"].some((key) => body[key] !== undefined);
  if (v2Changed) return true;

  if (body.actionTaken !== undefined) {
    const trimmed = typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";
    if (trimmed !== (current.action_taken || "")) return true;
  }

  return false;
};

// Pure: true when an edit actually changed something worth an "updated"
// history entry — any meaningful change above, or a notes/photos edit.
// Exported for tests.
const isRecordableAssessmentEdit = (body, current) => {
  if (isMeaningfulAssessmentChange(body, current)) return true;
  if (body.notes !== undefined) {
    const trimmed = typeof body.notes === "string" ? body.notes.trim() : "";
    if (trimmed !== (current.notes || "")) return true;
  }
  return body.photos !== undefined;
};

// Pure: true when an edit changed Action Taken and nothing else — History
// then says "Action Taken Updated" rather than "Health Assessment Updated".
// Exported for tests.
const isActionTakenOnlyEdit = (body, current) => {
  if (body.actionTaken === undefined) return false;
  const trimmed = typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";
  if (trimmed === (current.action_taken || "")) return false;
  const fieldChanged = FIELD_KEYS.some((key) => body[key] !== undefined && body[key] !== current[FIELD_COLUMNS[key]]);
  const notesChanged =
    body.notes !== undefined && (typeof body.notes === "string" ? body.notes.trim() : "") !== (current.notes || "");
  return !fieldChanged && !notesChanged && body.photos === undefined;
};

// Applies the update and, when it really changed something, appends the
// "updated" history entry — in ONE transaction. Editing never touches the
// linked task: a completed Health Assessment task stays completed.
const updateWithHistory = async (req, body, current, actor) =>
  withTransaction(async (client) => {
    const updated = await applyAssessmentUpdate(req, body, current, client);
    if (updated.error || !isRecordableAssessmentEdit(body, current)) return updated;
    await recordHealthActivity(client, {
      farmId: current.farm_id,
      ownerId: current.owner_id,
      sowId: current.sow_id,
      assessmentId: current.id,
      taskId: current.task_id ?? null,
      caretakerId: actor.caretakerId ?? null,
      actorUid: req.user.uid,
      actorName: actor.name,
      action: isActionTakenOnlyEdit(body, current) ? "action_updated" : "updated",
      sowNumber: current.sow_number,
      riskLevel: updated.row.risk_level,
    });
    return updated;
  });

// Shared dynamic-update builder for updateAssessment/updateMyAssessment —
// `current` is the existing PostgreSQL row. Every SET column name comes
// from a fixed whitelist (FIELD_COLUMNS plus the few literal names below),
// never from user input; only values are parameterized.
const applyAssessmentUpdate = async (req, body, current, db = pool) => {
  if (Number(current.form_version) === 2) return applyAssessmentUpdateV2(req, body, current, db);
  const setClauses = ["updated_at = now()"];
  const values = [];
  const mergedForm = {};

  for (const key of FIELD_KEYS) {
    const column = FIELD_COLUMNS[key];
    if (body[key] !== undefined) {
      if (!validField(key, body[key])) {
        return { error: { status: 400, message: `${key} must be one of: ${ASSESSMENT_FIELDS[key].join(", ")}.` } };
      }
      values.push(body[key]);
      setClauses.push(`${column} = $${values.length}`);
      mergedForm[key] = body[key];
    } else {
      mergedForm[key] = current[column];
    }
  }

  if (body.notes !== undefined) {
    values.push(typeof body.notes === "string" ? body.notes.trim() : "");
    setClauses.push(`notes = $${values.length}`);
  }

  if (body.photos !== undefined) {
    const photos = parsePhotos(body.photos);
    if (photos.error) {
      return { error: { status: 400, message: photos.error } };
    }
    values.push(photos.value);
    setClauses.push(`photos = $${values.length}`);
  }

  // Action Taken — freeform text, additive to the assessment and unrelated
  // to the risk calculation below. Re-stamps actionTakenBy to whoever saves
  // it, matching the Figma prototype's behavior.
  if (body.actionTaken !== undefined) {
    const trimmed = typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";
    values.push(trimmed);
    setClauses.push(`action_taken = $${values.length}`);
    // Stamped only when the text actually changes — the follow-up's own
    // "Updated …" time (the assessment's / task's completion is untouched).
    if (trimmed !== (current.action_taken || "")) {
      setClauses.push(trimmed ? "action_taken_at = now()" : "action_taken_at = NULL");
    }
    values.push(trimmed ? actionByLabel(req) : "");
    setClauses.push(`action_taken_by = $${values.length}`);
    values.push(trimmed ? req.user.uid : null);
    setClauses.push(`action_taken_by_uid = $${values.length}`);
  }

  const risk = calculateAssessmentRisk(mergedForm);
  values.push(risk.riskLevel);
  setClauses.push(`risk_level = $${values.length}`);
  values.push(risk.riskIndicators);
  setClauses.push(`risk_indicators = $${values.length}`);
  values.push(risk.recommendation);
  setClauses.push(`recommendation = $${values.length}`);

  values.push(current.id);
  const { rows } = await db.query(
    `UPDATE health_assessments SET ${setClauses.join(", ")} WHERE id = $${values.length} RETURNING ${SELECT_COLUMNS}`,
    values
  );
  return { row: rows[0] };
};

const V2_COLUMNS = {
  appetite: "appetite",
  activityLevel: "activity_level",
  movement: "movement",
  bodyCondition: "body_condition",
  bodySigns: "body_signs",
  pregnancySigns: "pregnancy_signs",
  udderSigns: "udder_signs",
  behavior: "behavior",
};

// v2 edit: merge the changed answers, re-validate for her stage, re-run the
// rules (against the check before this one) — plus notes/photos/Action Taken.
const applyAssessmentUpdateV2 = async (req, body, current, db) => {
  const setClauses = ["updated_at = now()"];
  const values = [];
  const merged = v2AnswersOf(current);
  const sent = v2AnswersFrom(body);
  for (const key of Object.keys(V2_COLUMNS)) {
    if (body[key] !== undefined) merged[key] = sent[key];
  }
  const stage = stageOf(current);
  const invalid = validateV2Answers(merged, stage);
  if (invalid) return { error: { status: 400, message: invalid } };
  for (const [key, column] of Object.entries(V2_COLUMNS)) {
    if (body[key] === undefined) continue;
    values.push(merged[key]);
    setClauses.push(`${column} = $${values.length}`);
  }
  if (body.notes !== undefined) {
    values.push(typeof body.notes === "string" ? body.notes.trim() : "");
    setClauses.push(`notes = $${values.length}`);
  }
  if (body.photos !== undefined) {
    const photos = parsePhotos(body.photos);
    if (photos.error) return { error: { status: 400, message: photos.error } };
    values.push(photos.value);
    setClauses.push(`photos = $${values.length}`);
  }
  if (body.actionTaken !== undefined) {
    const trimmed = typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";
    values.push(trimmed);
    setClauses.push(`action_taken = $${values.length}`);
    if (trimmed !== (current.action_taken || "")) {
      setClauses.push(trimmed ? "action_taken_at = now()" : "action_taken_at = NULL");
    }
    values.push(trimmed ? actionByLabel(req) : "");
    setClauses.push(`action_taken_by = $${values.length}`);
    values.push(trimmed ? req.user.uid : null);
    setClauses.push(`action_taken_by_uid = $${values.length}`);
  }
  const answersChanged = Object.keys(V2_COLUMNS).some((key) => body[key] !== undefined);
  if (answersChanged) {
    // Re-answered with the current checklist: the dropped questions go.
    merged.waterIntake = null;
    merged.manure = null;
    merged.breathing = [];
    merged.temperatureC = null;
    setClauses.push("water_intake = NULL", "manure = NULL", "breathing = '{}'", "temperature_c = NULL");
    const previousCodes = await previousCodesFor(current.sow_id, current.assessment_date, current.id, db);
    const risk = evaluateV2({
      answers: merged,
      stage,
      gestationDay: current.gestation_day,
      daysAfterFarrowing: stage === "lactating" ? daysAfterFarrowingOf(current) : null,
      previousCodes,
    });
    for (const [column, value] of [
      ["risk_level", risk.riskLevel],
      ["risk_indicators", risk.riskIndicators],
      ["recommendation", V2_RECOMMENDATIONS[risk.riskLevel]],
      ["not_improving", risk.notImproving],
    ]) {
      values.push(value);
      setClauses.push(`${column} = $${values.length}`);
    }
  }
  values.push(current.id);
  const { rows } = await db.query(
    `UPDATE health_assessments SET ${setClauses.join(", ")} WHERE id = $${values.length} RETURNING ${SELECT_COLUMNS}`,
    values
  );
  return { row: rows[0] };
};

// PATCH /api/health-assessments/:id — Owner-scoped.
const updateAssessment = async (req, res) => {
  try {
    const current = await getOwned(req.params.id, req);
    if (!current) {
      return res.status(404).json({ success: false, message: "Health assessment not found." });
    }

    if (current.undone_at) {
      return res.status(409).json({ success: false, message: "This assessment was undone and can no longer be edited." });
    }

    const body = req.body || {};
    const meaningfulChange = isMeaningfulAssessmentChange(body, current);

    const { error, row } = await updateWithHistory(req, body, current, {
      name: req.userProfile?.displayName || req.userProfile?.email || "Owner",
    });
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    // Notify the sow's assigned Caretaker, but only on a genuine, meaningful
    // change — never for a no-op update (unchanged checklist/actionTaken) or
    // a purely administrative notes/photos edit.
    if (meaningfulChange) {
      try {
        const { rows: sowRows } = await pool.query(`SELECT assigned_to FROM sows WHERE id = $1`, [
          current.sow_id,
        ]);
        const assignedTo = sowRows[0]?.assigned_to ?? null;
        if (assignedTo) {
          await notifyCaretaker(assignedTo, current.farm_id, "healthAssessmentUpdatedByOwner", {
            sowId: current.sow_id,
            breedingId: current.breeding_id,
            healthAssessmentId: current.id,
            sowNumber: current.sow_number,
            riskLevel: row.risk_level,
          });
        }
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, assessment: serializeAssessment(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update health assessment." });
  }
};

// PATCH /api/health-assessments/mine/:id — Caretaker-only.
const updateMyAssessment = async (req, res) => {
  try {
    const resolved = await resolveMyOwnedAssessment(req, req.params.id);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Health assessment not found." });
    }
    const { caretaker, current } = resolved;
    if (current.undone_at) {
      return res.status(409).json({ success: false, message: "This assessment was undone and can no longer be edited." });
    }

    const body = req.body || {};
    const meaningfulChange = isMeaningfulAssessmentChange(body, current);
    const actionOnly = isActionTakenOnlyEdit(body, current);

    const { error, row } = await updateWithHistory(req, body, current, {
      name: req.userProfile?.displayName || req.userProfile?.email || "Caretaker",
      caretakerId: caretaker.id,
    });
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    // Notify the Owner, but only on a genuine, meaningful change — mirrors
    // updateAssessment's own gate above. Never notifies the Caretaker
    // themselves (there is no such path here).
    if (meaningfulChange) {
      try {
        const caretakerName = req.userProfile?.displayName || req.userProfile?.email || "Caretaker";
        await notifyOwner(current.owner_id, current.farm_id, "healthAssessmentUpdated", {
          caretakerName,
          sowId: current.sow_id,
          breedingId: current.breeding_id,
          healthAssessmentId: current.id,
          sowNumber: current.sow_number,
          riskLevel: row.risk_level,
          actionTaken: actionOnly ? row.action_taken || "" : "",
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, assessment: serializeAssessment(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update health assessment." });
  }
};

// DELETE /api/health-assessments/:id — hard delete. Owner-scoped. Nothing
// references a health assessment as a parent (notifications.health_
// assessment_id is ON DELETE SET NULL), so no historical-data safety check
// is needed here, unlike deleteSow/deleteBreeding.
const deleteAssessment = async (req, res) => {
  try {
    const current = await getOwned(req.params.id, req);
    if (!current) {
      return res.status(404).json({ success: false, message: "Health assessment not found." });
    }

    // Deleting a health assessment only materially changes what the sow's
    // assigned Caretaker currently sees (web's SowConditionPage picks the
    // most recent assessment per breeding, same ORDER BY as SELECT_COLUMNS'
    // own "assessment_date DESC, created_at DESC") when the deleted row WAS
    // that latest one. Deleting an older, already-superseded assessment
    // changes nothing anyone currently sees — pure historical cleanup, no
    // notification (see final report's classification).
    let wasLatestForBreeding = false;
    if (current.breeding_id) {
      const { rows: newerRows } = await pool.query(
        `SELECT 1 FROM health_assessments
         WHERE breeding_id = $1 AND id != $2 AND undone_at IS NULL
           AND (assessment_date, created_at) > ($3::date, $4::timestamptz)
         LIMIT 1`,
        [current.breeding_id, current.id, current.assessment_date, current.created_at]
      );
      wasLatestForBreeding = newerRows.length === 0;
    }

    const result = await pool.query(
      `DELETE FROM health_assessments WHERE id = $1 AND farm_id = $2 AND owner_id = $3`,
      [req.params.id, req.farmId, req.user.uid]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Health assessment not found." });
    }

    if (wasLatestForBreeding) {
      try {
        const { rows: sowRows } = await pool.query(`SELECT assigned_to FROM sows WHERE id = $1`, [
          current.sow_id,
        ]);
        const assignedTo = sowRows[0]?.assigned_to ?? null;
        if (assignedTo) {
          await notifyCaretaker(assignedTo, current.farm_id, "healthAssessmentDeletedByOwner", {
            sowId: current.sow_id,
            breedingId: current.breeding_id,
            sowNumber: current.sow_number,
          });
        }
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, message: "Health assessment deleted." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete health assessment." });
  }
};

// ── Condition History (existing History UI) ──────────────────────────────
// Every assessment of one gestation cycle — INCLUDING undone ones (history,
// flagged with who undid it and when) — each with the task it completed (if
// any) and its audit trail (completed / updated / undone). Current-state
// lists above never include undone assessments; this is the only read that
// does.

/** Pure: one history entry. `row` = assessment columns + task_* join
 *  columns; `trail` = that assessment's activity rows, oldest first. */
const serializeHistoryEntry = (row, trail = []) => ({
  ...serializeAssessment(row),
  completedAt: toISO(row.created_at),
  completedByName: row.submitted_by_name || "",
  task: row.task_id && row.task_title != null
    ? {
        id: row.task_id,
        title: row.task_title,
        createdAt: toISO(row.task_created_at),
        createdByName: row.task_created_by_name || "",
        assignedToName: row.task_assigned_to_name || "",
        // null: the Owner's own task (a recheck they took).
        assignedTo: row.task_assigned_to ?? null,
        assignedToUid: row.task_assigned_to_uid ?? null,
        dueDate: row.task_due_date ?? null,
        dueTime: row.task_due_time ?? null,
      }
    : null,
  activities: trail.map((a) => ({
    action: a.action,
    actorName: a.actor_name || "",
    at: toISO(a.created_at),
  })),
});

const loadHistory = async (breedingId, sowId = null) => {
  const { rows } = await pool.query(
    `SELECT h.*,
            t.title AS task_title, t.created_at AS task_created_at,
            t.due_date::text AS task_due_date, t.due_time AS task_due_time,
            COALESCE(cu.display_name, cu.email) AS task_created_by_name,
            COALESCE(au.display_name, c.email) AS task_assigned_to_name,
            t.assigned_to AS task_assigned_to, c.caretaker_uid AS task_assigned_to_uid
     FROM (SELECT ${LIST_COLUMNS} FROM health_assessments
           WHERE ($1::text IS NOT NULL AND breeding_id = $1)
              OR ($1::text IS NULL AND sow_id = $2 AND breeding_id IS NULL)) h
     LEFT JOIN tasks t ON t.id = h.task_id
     LEFT JOIN users cu ON cu.uid = COALESCE(t.created_by, t.owner_id)
     LEFT JOIN caretakers c ON c.id = t.assigned_to
     LEFT JOIN users au ON au.uid = c.caretaker_uid
     ORDER BY h.assessment_date DESC, h.created_at DESC`,
    [breedingId, sowId]
  );
  const ids = rows.map((r) => r.id);
  const { rows: trail } = ids.length
    ? await pool.query(
        `SELECT health_assessment_id, action, actor_name, created_at FROM health_assessment_activities
         WHERE health_assessment_id = ANY($1) ORDER BY created_at ASC`,
        [ids]
      )
    : { rows: [] };
  return rows.map((row) =>
    serializeHistoryEntry(row, trail.filter((a) => a.health_assessment_id === row.id))
  );
};

// GET /api/health-assessments/history?breedingId= — Owner, farm-scoped.
// ?sowId= instead: a never-bred sow's (Open-stage) assessments, no cycle.
const getAssessmentHistory = async (req, res) => {
  try {
    const breedingId = req.query?.breedingId;
    const sowId = req.query?.sowId;
    if (!breedingId && typeof sowId === "string" && sowId) {
      const { rows } = await pool.query(`SELECT farm_id, owner_id FROM sows WHERE id = $1`, [sowId]);
      if (!rows[0] || !inFarm(rows[0], req)) {
        return res.status(404).json({ success: false, message: "Sow not found." });
      }
      return res.json({ success: true, history: await loadHistory(null, sowId) });
    }
    if (!breedingId || typeof breedingId !== "string") {
      return res.status(400).json({ success: false, message: "breedingId is required." });
    }
    const { rows } = await pool.query(`SELECT farm_id, owner_id FROM breedings WHERE id = $1`, [breedingId]);
    if (!rows[0] || !inFarm(rows[0], req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    res.json({ success: true, history: await loadHistory(breedingId) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load assessment history." });
  }
};

// GET /api/health-assessments/mine/history?breedingId= — Caretaker; only for
// a sow currently assigned to them (same rule as every other /mine route).
const getMyAssessmentHistory = async (req, res) => {
  try {
    const breedingId = req.query?.breedingId;
    const sowId = req.query?.sowId;
    if (!breedingId && typeof sowId === "string" && sowId) {
      const caretaker = await findMyActiveCaretaker(req.user.uid);
      const { rows } = await pool.query(`SELECT farm_id, assigned_to FROM sows WHERE id = $1`, [sowId]);
      if (!caretaker || !rows[0] || rows[0].farm_id !== caretaker.farm_id || !canSubmitHealthAssessment(rows[0], caretaker)) {
        return res.status(404).json({ success: false, message: "Sow not found." });
      }
      return res.json({ success: true, history: await loadHistory(null, sowId) });
    }
    if (!breedingId || typeof breedingId !== "string") {
      return res.status(400).json({ success: false, message: "breedingId is required." });
    }
    const resolved = await resolveMyAssessableBreeding(req, breedingId);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    res.json({ success: true, history: await loadHistory(breedingId) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load assessment history." });
  }
};

// GET /api/health-assessments/:id/photos — one assessment's photos (Owner).
const getAssessmentPhotos = async (req, res) => {
  try {
    const row = await getOwned(req.params.id, req);
    if (!row) return res.status(404).json({ success: false, message: "Health assessment not found." });
    res.json({ success: true, photos: Array.isArray(row.photos) ? row.photos : [] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load the photos." });
  }
};

// GET /api/health-assessments/mine/:id/photos — the same, for a caretaker's
// own sow.
const getMyAssessmentPhotos = async (req, res) => {
  try {
    const resolved = await resolveMyOwnedAssessment(req, req.params.id);
    if (!resolved) return res.status(404).json({ success: false, message: "Health assessment not found." });
    const photos = resolved.current.photos;
    res.json({ success: true, photos: Array.isArray(photos) ? photos : [] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load the photos." });
  }
};

module.exports = {
  listAssessments,
  getAssessmentPhotos,
  getMyAssessmentPhotos,
  createAssessment,
  updateAssessment,
  deleteAssessment,
  getMyHealthAssessments,
  createMyAssessment,
  updateMyAssessment,
  getAssessmentHistory,
  getMyAssessmentHistory,
  // exported for unit tests (pure functions — no database call)
  filterMyAssessments,
  isAssessableByCaretaker,
  buildOwnerNotification,
  buildCaretakerNotification,
  isMeaningfulAssessmentChange,
  isRecordableAssessmentEdit,
  serializeHistoryEntry,
  isActionTakenOnlyEdit,
  codesForRow,
  adviceForRow,
  v2AnswersFrom,
};
