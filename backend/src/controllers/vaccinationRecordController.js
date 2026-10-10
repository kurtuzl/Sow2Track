const { pool } = require("../config/postgres");
const { findMyActiveCaretaker, canSubmitHealthAssessment } = require("../utils/caretakerAccess");
const { manilaToday, isRealDate } = require("../utils/gestation");
const rules = require("../utils/vaccinationRules");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = ["sow", "piglet"];
const CATEGORIES = ["vaccine", "medication", "practice"];

// Columns selected on every read — scheduled_date/completed_date are cast to
// text so they always come back as plain "YYYY-MM-DD" strings, independent
// of node-postgres's DATE type parsing (mirrors healthAssessmentController's
// SELECT_COLUMNS).
const SELECT_COLUMNS = `id, farm_id, owner_id, sow_id, breeding_id, type, name, category, notes,
  timing_key, scheduled_date::text AS scheduled_date, completed,
  completed_date::text AS completed_date, completed_by, completion_notes, is_ad_hoc,
  created_at, updated_at`;

const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

// A row belongs to the request's active farm.
const inFarm = (row, req) => row && row.farm_id === req.farmId && row.owner_id === req.user.uid;

const actionByLabel = (req) => {
  const name = req.userProfile?.displayName || req.userProfile?.email || "Owner";
  const role = req.userProfile?.role || "Owner";
  return `${name} • ${role}`;
};

// Shape returned to clients — matches VaccinationRecord in web/src/lib/types.ts.
const serializeRecord = (row) => ({
  id: row.id,
  farmId: row.farm_id,
  ownerId: row.owner_id,
  sowId: row.sow_id,
  breedingId: row.breeding_id,
  type: row.type,
  name: row.name,
  category: row.category,
  notes: row.notes || "",
  timingKey: row.timing_key ?? null,
  scheduledDate: row.scheduled_date ?? null,
  completed: row.completed,
  completedDate: row.completed_date ?? null,
  completedBy: row.completed_by ?? null,
  completionNotes: row.completion_notes ?? null,
  isAdHoc: row.is_ad_hoc,
  createdAt: toISO(row.created_at),
  updatedAt: toISO(row.updated_at),
});

// Loads every breeding of a sow — the input to the lifecycle rules. Kept on
// an object so tests can stub it without a database.
const lifecycle = {
  async loadSowBreedings(sowId) {
    const { rows } = await pool.query(
      `SELECT id, breeding_date::text AS breeding_date,
         expected_farrowing_date::text AS expected_farrowing_date,
         farrowing_date::text AS farrowing_date, pregnancy_status, completed
       FROM breedings WHERE sow_id = $1`,
      [sowId]
    );
    return rows;
  },
};

// Whether a record of `type` on `breedingId` may be created or changed right
// now (the sow's CURRENT gestation or lactation cycle only — see
// utils/vaccinationRules.js). Returns { error: {status, message} } or
// { refDate } for the record's timing-column windows.
const cycleAccess = async ({ sowId, breedingId, type }) => {
  const state = rules.sowStatusOf(await lifecycle.loadSowBreedings(sowId), manilaToday());
  const result = rules.writableCycle({ type, breedingId }, state);
  if (result.error) return { error: { status: 409, message: result.error } };
  return { refDate: result.refDate, status: result.status };
};

const recordOf = (row) => ({
  type: row.type,
  timingKey: row.timing_key ?? null,
  scheduledDate: row.scheduled_date ?? null,
});

// Fetch a vaccination record and confirm it belongs to the request's active farm.
const getOwned = async (id, req) => {
  const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM vaccination_records WHERE id = $1`, [id]);
  const row = rows[0];
  if (!row || !inFarm(row, req)) return null;
  return row;
};

// Resolves the caller's active caretaker relationship and verifies a single
// breeding both belongs to their farm and is for a sow assigned to them.
// Vaccination & Medication uses the SAME authorization rule as Health
// Assessment (sow assignment alone — see caretakerAccess.canSubmitHealthAssessment)
// since it is a sibling tab of the same Health page, not a separate
// permission. Returns { caretaker, breeding, sow } on success or null.
const resolveMyAssessableBreeding = async (req, breedingId) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;

  const { rows: breedingRows } = await pool.query(
    `SELECT id, sow_id, farm_id, owner_id FROM breedings WHERE id = $1`,
    [breedingId]
  );
  const breeding = breedingRows[0];
  if (!breeding) return null;

  const { rows: sowRows } = await pool.query(`SELECT id, assigned_to FROM sows WHERE id = $1`, [
    breeding.sow_id,
  ]);
  const sow = sowRows[0] || null;

  if (breeding.farm_id !== caretaker.farm_id || !canSubmitHealthAssessment(sow, caretaker)) return null;
  return { caretaker, breeding, sow };
};

// Resolves the caller's active caretaker relationship and verifies a sow
// (with NO breeding cycle given — the sow-type-only "no cycle" creation
// path, see parseCreateBody's piglet-requires-breedingId rule) is both in
// their farm and currently assigned to them. Returns { caretaker, sow } on
// success or null.
const resolveMySow = async (req, sowId) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;

  const { rows } = await pool.query(`SELECT id, farm_id, owner_id, assigned_to FROM sows WHERE id = $1`, [
    sowId,
  ]);
  const sow = rows[0];
  if (!sow || sow.farm_id !== caretaker.farm_id || !canSubmitHealthAssessment(sow, caretaker)) return null;

  return { caretaker, sow };
};

// Resolves the caller's active caretaker relationship and verifies a single
// existing vaccination record both belongs to their farm and is for a sow
// assigned to them. Returns { caretaker, current } on success or null.
const resolveMyOwnedRecord = async (req, recordId) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;

  const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM vaccination_records WHERE id = $1`, [
    recordId,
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

// Validate the shared create-time fields. Returns { error } or { value }.
// sowId/breedingId themselves are NOT validated here — resolving and
// authorizing them always requires a database lookup, so that's entirely a
// controller-level concern (createRecord/createMyRecord). This function only
// enforces the one breedingId-related rule that IS pure: a piglet record
// always belongs to a litter's breeding row (see chk_vax_breeding_required_
// for_piglet), a sow record may stand alone.
const parseCreateBody = (body) => {
  if (!TYPES.includes(body.type)) {
    return { error: `type must be one of: ${TYPES.join(", ")}.` };
  }
  if (body.type === "piglet" && (!body.breedingId || typeof body.breedingId !== "string")) {
    return { error: "breedingId is required for piglet records." };
  }
  if (!CATEGORIES.includes(body.category)) {
    return { error: `category must be one of: ${CATEGORIES.join(", ")}.` };
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return { error: "name is required." };
  }
  if (body.scheduledDate !== undefined && body.scheduledDate !== null && !DATE_RE.test(body.scheduledDate)) {
    return { error: "scheduledDate must be a YYYY-MM-DD date." };
  }
  if (body.scheduledDate && !isRealDate(body.scheduledDate)) {
    return { error: "scheduledDate must be a real date (YYYY-MM-DD)." };
  }
  const isAdHoc = body.isAdHoc === true;
  let completedDate = null;
  let completedBy = null;
  let completionNotes = null;
  if (isAdHoc) {
    if (!body.completedDate || !DATE_RE.test(body.completedDate)) {
      return { error: "completedDate is required (YYYY-MM-DD) for an already-completed record." };
    }
    completedDate = body.completedDate;
    completedBy = typeof body.completedBy === "string" && body.completedBy.trim() ? body.completedBy.trim() : null;
    completionNotes =
      typeof body.completionNotes === "string" && body.completionNotes.trim()
        ? body.completionNotes.trim()
        : null;
  }

  return {
    value: {
      type: body.type,
      name,
      category: body.category,
      notes: typeof body.notes === "string" ? body.notes.trim() : "",
      timingKey: typeof body.timingKey === "string" && body.timingKey ? body.timingKey : null,
      scheduledDate: isAdHoc ? null : body.scheduledDate || null,
      completed: isAdHoc,
      completedDate,
      completedBy,
      completionNotes,
      isAdHoc,
    },
  };
};

// Shared insert used by both createRecord and createMyRecord.
const insertRecord = async (body, { ownerId, farmId, sowId, breedingId }) => {
  const parsed = parseCreateBody(body);
  if (parsed.error) return { error: { status: 400, message: parsed.error } };
  const v = parsed.value;

  // Only the sow's current gestation/lactation cycle accepts new records.
  const access = await cycleAccess({ sowId, breedingId, type: v.type });
  if (access.error) return { error: access.error };
  const asRecord = { type: v.type, timingKey: v.timingKey, scheduledDate: v.scheduledDate };
  // In gestation, an after-farrowing record waits for the actual farrowing
  // day for its date (and can't be recorded as done yet).
  const awaitingError = rules.awaitingFarrowingError({ ...asRecord, completing: v.isAdHoc }, access.status);
  if (awaitingError) return { error: { status: 400, message: awaitingError } };
  const dateError = v.isAdHoc
    ? rules.validateCompletedDate(v.completedDate, asRecord, access.refDate, manilaToday())
    : rules.validateScheduledDate(asRecord, access.refDate, manilaToday());
  if (dateError) return { error: { status: 400, message: dateError } };

  const { rows } = await pool.query(
    `INSERT INTO vaccination_records (
       farm_id, owner_id, sow_id, breeding_id, type, name, category, notes, timing_key,
       scheduled_date, completed, completed_date, completed_by, completion_notes, is_ad_hoc
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     RETURNING ${SELECT_COLUMNS}`,
    [
      farmId,
      ownerId,
      sowId,
      breedingId,
      v.type,
      v.name,
      v.category,
      v.notes,
      v.timingKey,
      v.scheduledDate,
      v.completed,
      v.completedDate,
      v.completedBy,
      v.completionNotes,
      v.isAdHoc,
    ]
  );
  return { row: rows[0] };
};

// GET /api/vaccination-records — Owner-scoped, whole farm. Mirrors
// listAssessments: the frontend filters by breedingId/sowId/type client-side,
// same as the Figma prototype's own vaxRecords.filter(...) usage.
const listRecords = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${SELECT_COLUMNS} FROM vaccination_records WHERE farm_id = $1
       ORDER BY scheduled_date ASC NULLS LAST, created_at ASC`,
      [req.farmId]
    );
    res.json({ success: true, records: rows.map(serializeRecord) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load vaccination & medication records." });
  }
};

// GET /api/vaccination-records/mine — Caretaker-only, scoped to sows
// currently assigned to the caller.
const getMyRecords = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    const { rows } = await pool.query(
      `SELECT ${SELECT_COLUMNS} FROM vaccination_records
       WHERE farm_id = $1 AND sow_id IN (SELECT id FROM sows WHERE farm_id = $1 AND assigned_to = $2)
       ORDER BY scheduled_date ASC NULLS LAST, created_at ASC`,
      [caretaker.farm_id, caretaker.id]
    );

    res.json({ success: true, records: rows.map(serializeRecord) });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to load your assigned vaccination & medication records.",
    });
  }
};

// POST /api/vaccination-records — Owner-scoped.
// Two resolution paths, matching chk_vax_breeding_required_for_piglet:
//   - breedingId given: it (and its sow) must belong to the active farm;
//     sowId, if also given, must match that breeding's own sow.
//   - breedingId omitted: only valid for a `type: 'sow'` record (a piglet
//     record with no breedingId is rejected by parseCreateBody below) — the
//     sow itself must still belong to the active farm.
const createRecord = async (req, res) => {
  try {
    const body = req.body || {};

    if (body.breedingId) {
      if (typeof body.breedingId !== "string") {
        return res.status(400).json({ success: false, message: "breedingId must be a string." });
      }
      const { rows: breedingRows } = await pool.query(
        `SELECT id, sow_id, farm_id, owner_id FROM breedings WHERE id = $1`,
        [body.breedingId]
      );
      const breeding = breedingRows[0];
      if (!breeding || !inFarm(breeding, req)) {
        return res.status(404).json({ success: false, message: "Breeding not found." });
      }
      if (body.sowId && body.sowId !== breeding.sow_id) {
        return res.status(400).json({ success: false, message: "sowId does not match breedingId." });
      }

      const { error, row } = await insertRecord(body, {
        ownerId: req.user.uid,
        farmId: breeding.farm_id ?? req.farmId,
        sowId: breeding.sow_id,
        breedingId: breeding.id,
      });
      if (error) return res.status(error.status).json({ success: false, message: error.message });
      return res.status(201).json({ success: true, record: serializeRecord(row) });
    }

    if (!body.sowId || typeof body.sowId !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "sowId is required when breedingId is not provided." });
    }
    const { rows: sowRows } = await pool.query(`SELECT id, farm_id, owner_id FROM sows WHERE id = $1`, [
      body.sowId,
    ]);
    const sow = sowRows[0];
    if (!sow || !inFarm(sow, req)) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }

    const { error, row } = await insertRecord(body, {
      ownerId: req.user.uid,
      farmId: sow.farm_id ?? req.farmId,
      sowId: sow.id,
      breedingId: null,
    });
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.status(201).json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save the record." });
  }
};

// POST /api/vaccination-records/mine — Caretaker-only. Same two resolution
// paths as createRecord above, each re-checked against the caller's own
// active assignment (never a client-supplied permission).
const createMyRecord = async (req, res) => {
  try {
    const body = req.body || {};

    if (body.breedingId) {
      if (typeof body.breedingId !== "string") {
        return res.status(400).json({ success: false, message: "breedingId must be a string." });
      }
      const resolved = await resolveMyAssessableBreeding(req, body.breedingId);
      if (!resolved) {
        return res.status(404).json({ success: false, message: "Breeding not found." });
      }
      const { breeding } = resolved;
      if (body.sowId && body.sowId !== breeding.sow_id) {
        return res.status(400).json({ success: false, message: "sowId does not match breedingId." });
      }

      const { error, row } = await insertRecord(body, {
        ownerId: breeding.owner_id,
        farmId: breeding.farm_id,
        sowId: breeding.sow_id,
        breedingId: breeding.id,
      });
      if (error) return res.status(error.status).json({ success: false, message: error.message });
      return res.status(201).json({ success: true, record: serializeRecord(row) });
    }

    if (!body.sowId || typeof body.sowId !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "sowId is required when breedingId is not provided." });
    }
    const resolved = await resolveMySow(req, body.sowId);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }
    const { sow } = resolved;

    const { error, row } = await insertRecord(body, {
      ownerId: sow.owner_id,
      farmId: sow.farm_id,
      sowId: sow.id,
      breedingId: null,
    });
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.status(201).json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save the record." });
  }
};

// Shared dynamic-update builder for updateRecord/updateMyRecord — `current`
// is the existing PostgreSQL row. Every SET column name comes from a fixed
// whitelist, never from user input; only values are parameterized. Mirrors
// applyAssessmentUpdate's shape in healthAssessmentController.js.
const applyRecordUpdate = async (body, current) => {
  const access = await cycleAccess({ sowId: current.sow_id, breedingId: current.breeding_id, type: current.type });
  if (access.error) return { error: access.error };

  const setClauses = ["updated_at = now()"];
  const values = [];

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return { error: { status: 400, message: "name cannot be empty." } };
    values.push(name);
    setClauses.push(`name = $${values.length}`);
  }
  if (body.category !== undefined) {
    if (!CATEGORIES.includes(body.category)) {
      return { error: { status: 400, message: `category must be one of: ${CATEGORIES.join(", ")}.` } };
    }
    values.push(body.category);
    setClauses.push(`category = $${values.length}`);
  }
  if (body.notes !== undefined) {
    values.push(typeof body.notes === "string" ? body.notes.trim() : "");
    setClauses.push(`notes = $${values.length}`);
  }
  if (body.scheduledDate !== undefined) {
    if (body.scheduledDate !== null && !DATE_RE.test(body.scheduledDate)) {
      return { error: { status: 400, message: "scheduledDate must be a YYYY-MM-DD date." } };
    }
    const awaitingError = rules.awaitingFarrowingError(
      { ...recordOf(current), scheduledDate: body.scheduledDate || null },
      access.status
    );
    if (awaitingError) return { error: { status: 400, message: awaitingError } };
    const scheduleError = rules.validateScheduledDate(
      { ...recordOf(current), scheduledDate: body.scheduledDate || null },
      access.refDate,
      manilaToday(),
      current.scheduled_date ?? null
    );
    if (scheduleError) return { error: { status: 400, message: scheduleError } };
    values.push(body.scheduledDate || null);
    setClauses.push(`scheduled_date = $${values.length}`);
  }

  // Completion details are only editable while the record IS completed —
  // mirrors EditPracticeModal, which only shows these fields in that state.
  if (current.completed) {
    if (body.completedDate !== undefined) {
      if (!body.completedDate || !DATE_RE.test(body.completedDate)) {
        return { error: { status: 400, message: "completedDate must be a YYYY-MM-DD date." } };
      }
      const completedError = rules.validateCompletedDate(
        body.completedDate,
        recordOf(current),
        access.refDate,
        manilaToday()
      );
      if (completedError) return { error: { status: 400, message: completedError } };
      values.push(body.completedDate);
      setClauses.push(`completed_date = $${values.length}`);
    }
    if (body.completedBy !== undefined) {
      values.push(typeof body.completedBy === "string" && body.completedBy.trim() ? body.completedBy.trim() : null);
      setClauses.push(`completed_by = $${values.length}`);
    }
    if (body.completionNotes !== undefined) {
      values.push(
        typeof body.completionNotes === "string" && body.completionNotes.trim()
          ? body.completionNotes.trim()
          : null
      );
      setClauses.push(`completion_notes = $${values.length}`);
    }
  }

  if (setClauses.length === 1) {
    // Nothing but updated_at changed — still a valid no-op save.
    return { row: current };
  }

  values.push(current.id);
  const { rows } = await pool.query(
    `UPDATE vaccination_records SET ${setClauses.join(", ")} WHERE id = $${values.length} RETURNING ${SELECT_COLUMNS}`,
    values
  );
  return { row: rows[0] };
};

// PATCH /api/vaccination-records/:id — Owner-scoped.
const updateRecord = async (req, res) => {
  try {
    const current = await getOwned(req.params.id, req);
    if (!current) {
      return res.status(404).json({ success: false, message: "Record not found." });
    }
    const { error, row } = await applyRecordUpdate(req.body || {}, current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update the record." });
  }
};

// PATCH /api/vaccination-records/mine/:id — Caretaker-only.
const updateMyRecord = async (req, res) => {
  try {
    const resolved = await resolveMyOwnedRecord(req, req.params.id);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Record not found." });
    }
    const { error, row } = await applyRecordUpdate(req.body || {}, resolved.current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update the record." });
  }
};

// Shared Mark Done — sets completed=true + completion fields. `body` may
// optionally override completedDate/completedBy/completionNotes (mirrors
// MarkCompleteModal); otherwise defaults to today / the caller's own label.
const applyComplete = async (req, current) => {
  const access = await cycleAccess({ sowId: current.sow_id, breedingId: current.breeding_id, type: current.type });
  if (access.error) return { error: access.error };
  const awaitingError = rules.awaitingFarrowingError({ ...recordOf(current), completing: true }, access.status);
  if (awaitingError) return { error: { status: 400, message: awaitingError } };
  const today = manilaToday();
  // Defaults to today in Philippine time (not the server's UTC date).
  const completedDate =
    typeof req.body?.completedDate === "string" && req.body.completedDate ? req.body.completedDate : today;
  const completedError = rules.validateCompletedDate(completedDate, recordOf(current), access.refDate, today);
  if (completedError) return { error: { status: 400, message: completedError } };
  const completedBy =
    typeof req.body?.completedBy === "string" && req.body.completedBy.trim()
      ? req.body.completedBy.trim()
      : actionByLabel(req);
  const completionNotes =
    typeof req.body?.completionNotes === "string" && req.body.completionNotes.trim()
      ? req.body.completionNotes.trim()
      : null;

  const { rows } = await pool.query(
    `UPDATE vaccination_records
     SET completed = true, completed_date = $1, completed_by = $2, completion_notes = $3, updated_at = now()
     WHERE id = $4 RETURNING ${SELECT_COLUMNS}`,
    [completedDate, completedBy, completionNotes, current.id]
  );
  return { row: rows[0] };
};

// Shared Undo — reverts to planned (mirrors Figma's handleUndo exactly: all
// three completion fields are cleared, not just `completed`).
const applyUndo = async (current) => {
  const access = await cycleAccess({ sowId: current.sow_id, breedingId: current.breeding_id, type: current.type });
  if (access.error) return { error: access.error };
  const id = current.id;
  const { rows } = await pool.query(
    `UPDATE vaccination_records
     SET completed = false, completed_date = NULL, completed_by = NULL, completion_notes = NULL, updated_at = now()
     WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
    [id]
  );
  return { row: rows[0] };
};

// POST /api/vaccination-records/:id/complete — Owner-scoped.
const completeRecord = async (req, res) => {
  try {
    const current = await getOwned(req.params.id, req);
    if (!current) return res.status(404).json({ success: false, message: "Record not found." });
    const { error, row } = await applyComplete(req, current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to mark the record as done." });
  }
};

// POST /api/vaccination-records/mine/:id/complete — Caretaker-only.
const completeMyRecord = async (req, res) => {
  try {
    const resolved = await resolveMyOwnedRecord(req, req.params.id);
    if (!resolved) return res.status(404).json({ success: false, message: "Record not found." });
    const { error, row } = await applyComplete(req, resolved.current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to mark the record as done." });
  }
};

// POST /api/vaccination-records/:id/undo — Owner-scoped.
const undoRecord = async (req, res) => {
  try {
    const current = await getOwned(req.params.id, req);
    if (!current) return res.status(404).json({ success: false, message: "Record not found." });
    const { error, row } = await applyUndo(current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to undo completion." });
  }
};

// POST /api/vaccination-records/mine/:id/undo — Caretaker-only.
const undoMyRecord = async (req, res) => {
  try {
    const resolved = await resolveMyOwnedRecord(req, req.params.id);
    if (!resolved) return res.status(404).json({ success: false, message: "Record not found." });
    const { error, row } = await applyUndo(resolved.current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to undo completion." });
  }
};

// DELETE /api/vaccination-records/:id — hard delete. Owner-scoped. Nothing
// references a vaccination record as a parent, so no historical-data safety
// check is needed (mirrors deleteAssessment).
const deleteRecord = async (req, res) => {
  try {
    const current = await getOwned(req.params.id, req);
    if (!current) return res.status(404).json({ success: false, message: "Record not found." });
    const access = await cycleAccess({ sowId: current.sow_id, breedingId: current.breeding_id, type: current.type });
    if (access.error) return res.status(access.error.status).json({ success: false, message: access.error.message });
    const result = await pool.query(
      `DELETE FROM vaccination_records WHERE id = $1 AND farm_id = $2 AND owner_id = $3`,
      [req.params.id, req.farmId, req.user.uid]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Record not found." });
    }
    res.json({ success: true, message: "Record deleted." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete the record." });
  }
};

// DELETE /api/vaccination-records/mine/:id — Caretaker-only.
const deleteMyRecord = async (req, res) => {
  try {
    const resolved = await resolveMyOwnedRecord(req, req.params.id);
    if (!resolved) return res.status(404).json({ success: false, message: "Record not found." });
    const c = resolved.current;
    const access = await cycleAccess({ sowId: c.sow_id, breedingId: c.breeding_id, type: c.type });
    if (access.error) return res.status(access.error.status).json({ success: false, message: access.error.message });
    const result = await pool.query(`DELETE FROM vaccination_records WHERE id = $1`, [req.params.id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Record not found." });
    }
    res.json({ success: true, message: "Record deleted." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete the record." });
  }
};

module.exports = {
  listRecords,
  getMyRecords,
  createRecord,
  createMyRecord,
  updateRecord,
  updateMyRecord,
  completeRecord,
  completeMyRecord,
  undoRecord,
  undoMyRecord,
  deleteRecord,
  deleteMyRecord,
  // exported for unit tests (pure/near-pure — no database call)
  parseCreateBody,
  serializeRecord,
  // stubbed by tests (no database)
  lifecycle,
};
