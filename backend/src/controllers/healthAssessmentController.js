const { pool } = require("../config/postgres");
const {
  ASSESSMENT_FIELDS,
  calculateAssessmentRisk,
} = require("../utils/assessment");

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
  action_taken_by, photos, risk_level, risk_indicators, recommendation, created_at, updated_at`;

// A row belongs to the request's active farm.
const inFarm = (row, req) =>
  row && row.farm_id === req.farmId && row.owner_id === req.user.uid;

// Resolves the CALLER's own caretaker relationship from their verified
// Firebase uid — never from a client-supplied id. Reads PostgreSQL's
// caretakers table (same table sows.assigned_to's foreign key targets — see
// sowController.js/breedingController.js's identical functions and this
// migration's report for why this, not Firestore, is what must be queried).
const findMyActiveCaretaker = async (uid) => {
  const { rows } = await pool.query(`SELECT id, farm_id, status FROM caretakers WHERE caretaker_uid = $1`, [
    uid,
  ]);
  const row = rows[0];
  return row && row.status === "active" ? row : null;
};

// Pure: assessments already scoped to one farm, filtered to only those
// belonging to a sow in `mySowIds`. No longer used internally by
// getMyHealthAssessments (the SQL query below filters directly), but kept
// exported — myHomeEndpoints.test.js (shared across sow/breeding/
// health-assessment controllers) still tests it.
const filterMyAssessments = (assessments, mySowIds) =>
  assessments.filter((a) => mySowIds.has(a.sowId));

// Pure: true when `caretaker` may create/update a health assessment for the
// sow behind `breedingRow`/`sowRow` — same farm, sow assigned to them.
// Exported for unit tests.
const isAssessableByCaretaker = (breedingRow, sowRow, caretaker) =>
  Boolean(breedingRow) &&
  Boolean(sowRow) &&
  Boolean(caretaker) &&
  breedingRow.farm_id === caretaker.farm_id &&
  sowRow.assigned_to === caretaker.id;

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
  if (!sowRow || sowRow.assigned_to !== caretaker.id) return null;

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
    taskId: null,
    healthAssessmentId: fields.healthAssessmentId ?? null,
    data: {
      caretakerName: fields.caretakerName || "",
      sowNumber: fields.sowNumber || "",
      riskLevel: fields.riskLevel || "",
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
  riskLevel: row.risk_level,
  riskIndicators: Array.isArray(row.risk_indicators) ? row.risk_indicators : [],
  recommendation: row.recommendation || "",
  actionTaken: row.action_taken || "",
  actionTakenBy: row.action_taken_by || "",
  submittedBy: row.submitted_by,
  submittedByName: row.submitted_by_name || "",
  farmId: row.farm_id ?? null,
  ownerId: row.owner_id,
  createdAt: toISO(row.created_at),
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
      `SELECT ${SELECT_COLUMNS} FROM health_assessments WHERE farm_id = $1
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
      `SELECT ${SELECT_COLUMNS} FROM health_assessments
       WHERE farm_id = $1 AND sow_id IN (SELECT id FROM sows WHERE farm_id = $1 AND assigned_to = $2)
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
const insertAssessment = async (req, body, breeding, { ownerId, farmId, submittedByName }) => {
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

  const { rows } = await pool.query(
    `INSERT INTO health_assessments (
       farm_id, owner_id, breeding_id, sow_id, submitted_by, sow_number, submitted_by_name,
       assessment_date, gestation_day, appetite, activity_level, movement, physical_condition,
       behavior, other_signs, notes, action_taken, action_taken_by, photos, risk_level,
       risk_indicators, recommendation
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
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
    ]
  );

  return { row: rows[0], risk };
};

// POST /api/health-assessments — record a new assessment against an active
// (confirmed, not completed) breeding owned by the caller. sowId, sowNumber,
// gestationDay, assessmentDate and the risk result are all derived server-side.
const createAssessment = async (req, res) => {
  try {
    const body = req.body || {};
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
    if (breeding.completed) {
      return res.status(409).json({ success: false, message: "This gestation is already completed." });
    }
    if (breeding.pregnancy_status !== "confirmed") {
      return res.status(409).json({
        success: false,
        message: "Health assessments are only for confirmed gestations.",
      });
    }

    const { error, row, risk } = await insertAssessment(req, body, breeding, {
      ownerId: req.user.uid,
      farmId: breeding.farm_id ?? req.farmId,
      submittedByName: req.userProfile?.displayName || req.userProfile?.email || "Owner",
    });
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    // Notify the sow's assigned Caretaker, if any. Never blocks the Owner's
    // own response if it fails, and never fires when there is no assigned
    // Caretaker to notify.
    try {
      const { rows: sowRows } = await pool.query(`SELECT assigned_to FROM sows WHERE id = $1`, [
        breeding.sow_id,
      ]);
      const assignedTo = sowRows[0]?.assigned_to ?? null;
      if (assignedTo) {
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

    res.status(201).json({ success: true, assessment: serializeAssessment(row) });
  } catch (error) {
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
    if (!body.breedingId || typeof body.breedingId !== "string") {
      return res.status(400).json({ success: false, message: "breedingId is required." });
    }

    const resolved = await resolveMyAssessableBreeding(req, body.breedingId);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    const { breeding } = resolved;

    if (breeding.completed) {
      return res.status(409).json({ success: false, message: "This gestation is already completed." });
    }
    if (breeding.pregnancy_status !== "confirmed") {
      return res.status(409).json({
        success: false,
        message: "Health assessments are only for confirmed gestations.",
      });
    }

    const submittedByName = req.userProfile?.displayName || req.userProfile?.email || "Caretaker";
    const { error, row, risk } = await insertAssessment(req, body, breeding, {
      ownerId: breeding.owner_id,
      farmId: breeding.farm_id,
      submittedByName,
    });
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    // Notify the Owner. Never blocks the caretaker's own submit response if
    // it fails.
    // report.
    try {
      await notifyOwner(breeding.owner_id, breeding.farm_id, "healthAssessmentCreated", {
        caretakerName: submittedByName,
        sowId: breeding.sow_id,
        breedingId: body.breedingId,
        healthAssessmentId: row.id,
        sowNumber: breeding.sow_number || "",
        riskLevel: risk.riskLevel,
      });
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.status(201).json({ success: true, assessment: serializeAssessment(row) });
  } catch (error) {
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

  if (body.actionTaken !== undefined) {
    const trimmed = typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";
    if (trimmed !== (current.action_taken || "")) return true;
  }

  return false;
};

// Shared dynamic-update builder for updateAssessment/updateMyAssessment —
// `current` is the existing PostgreSQL row. Every SET column name comes
// from a fixed whitelist (FIELD_COLUMNS plus the few literal names below),
// never from user input; only values are parameterized.
const applyAssessmentUpdate = async (req, body, current) => {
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
    values.push(trimmed ? actionByLabel(req) : "");
    setClauses.push(`action_taken_by = $${values.length}`);
  }

  const risk = calculateAssessmentRisk(mergedForm);
  values.push(risk.riskLevel);
  setClauses.push(`risk_level = $${values.length}`);
  values.push(risk.riskIndicators);
  setClauses.push(`risk_indicators = $${values.length}`);
  values.push(risk.recommendation);
  setClauses.push(`recommendation = $${values.length}`);

  values.push(current.id);
  const { rows } = await pool.query(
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

    const body = req.body || {};
    const meaningfulChange = isMeaningfulAssessmentChange(body, current);

    const { error, row } = await applyAssessmentUpdate(req, body, current);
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
    const { current } = resolved;

    const body = req.body || {};
    const meaningfulChange = isMeaningfulAssessmentChange(body, current);

    const { error, row } = await applyAssessmentUpdate(req, body, current);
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
         WHERE breeding_id = $1 AND id != $2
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

module.exports = {
  listAssessments,
  createAssessment,
  updateAssessment,
  deleteAssessment,
  getMyHealthAssessments,
  createMyAssessment,
  updateMyAssessment,
  // exported for unit tests (pure functions — no database call)
  filterMyAssessments,
  isAssessableByCaretaker,
  buildOwnerNotification,
  buildCaretakerNotification,
  isMeaningfulAssessmentChange,
};
