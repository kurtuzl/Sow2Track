const { pool } = require("../config/postgres");
const { findMyActiveCaretaker, canSubmitHealthAssessment } = require("../utils/caretakerAccess");
const { manilaToday, isRealDate, readableDate } = require("../utils/gestation");
const careRules = require("../utils/caretakerCare");
const rules = require("../utils/vaccinationRules");
const { cleanPen, moveIn, undoMoveIn } = require("../utils/penMoves");
const {
  completeLinkedTask,
  reopenLinkedTask,
  syncLinkedTaskDueDates,
} = require("../utils/vaccinationRecordTasks");

// Task notifications live in taskController (which itself requires this
// file for cycleAccess) — loaded lazily to keep the require graph acyclic.
const taskNotify = () => require("./taskController");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = ["sow", "piglet"];
const CATEGORIES = ["vaccine", "medication", "practice"];

// Columns selected on every read — scheduled_date/completed_date are cast to
// text so they always come back as plain "YYYY-MM-DD" strings, independent
// of node-postgres's DATE type parsing (mirrors healthAssessmentController's
// SELECT_COLUMNS).
// linked_task: the caretaker task for this plan, if the Owner made one
// (tasks.vaccination_record_id) — shown as "Assigned to …" on the plan.
const SELECT_COLUMNS = `id, farm_id, owner_id, sow_id, breeding_id, type, name, category, notes,
  timing_key, scheduled_date::text AS scheduled_date, completed,
  completed_date::text AS completed_date, completed_by, completion_notes, is_ad_hoc,
  not_needed_reason, created_at, updated_at, created_by_uid, completed_by_uid,
  (SELECT COALESCE(NULLIF(cu.display_name, ''), cc.email)
     FROM caretakers cc JOIN users cu ON cu.uid = cc.caretaker_uid
     WHERE cc.caretaker_uid = vaccination_records.created_by_uid
       AND cc.farm_id = vaccination_records.farm_id
     LIMIT 1) AS created_by_caretaker_name,
  (SELECT row_to_json(lt) FROM (
     SELECT t.id, t.assigned_to, t.completed, t.title, t.due_date::text AS due_date,
       COALESCE(NULLIF(u.display_name, ''), c.email) AS assignee_name
     FROM tasks t
     LEFT JOIN caretakers c ON c.id = t.assigned_to
     LEFT JOIN users u ON u.uid = c.caretaker_uid
     WHERE t.vaccination_record_id = vaccination_records.id
     LIMIT 1
   ) lt) AS linked_task`;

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
  // Never done, and not needed any more — why ("sow-died", "piglets-sold"…).
  notNeededReason: row.not_needed_reason ?? null,
  // Who added it / who marked it done (null = unknown, before 2026-10-11).
  createdByUid: row.created_by_uid ?? null,
  completedByUid: row.completed_by_uid ?? null,
  // Set when a caretaker added it — "Added by Kurtaker".
  createdByCaretakerName: row.created_by_caretaker_name ?? null,
  createdAt: toISO(row.created_at),
  updatedAt: toISO(row.updated_at),
  // The caretaker task made for this plan, or null.
  task: row.linked_task
    ? {
        id: row.linked_task.id,
        assignedTo: row.linked_task.assigned_to ?? null,
        assigneeName: row.linked_task.assignee_name ?? null,
        completed: Boolean(row.linked_task.completed),
        dueDate: row.linked_task.due_date ?? null,
        title: row.linked_task.title ?? "",
      }
    : null,
});

// A plan's task follows it (best effort — the plan change itself already
// succeeded; a notification failure never fails the request).
const notifySafely = async (fn) => {
  try {
    await fn();
  } catch (error) {
    console.error(error);
  }
};

// Loads every breeding of a sow — the input to the lifecycle rules. Kept on
// an object so tests can stub it without a database.
const lifecycle = {
  async loadSowBreedings(sowId) {
    const { rows } = await pool.query(
      `SELECT id, breeding_date::text AS breeding_date,
         expected_farrowing_date::text AS expected_farrowing_date,
         farrowing_date::text AS farrowing_date, pregnancy_status, completed,
         weaned_on::text AS weaned_on,
         -- Her litter's Weaning marked done: the litter's care has ended.
         EXISTS (SELECT 1 FROM vaccination_records w
                 WHERE w.breeding_id = breedings.id AND w.completed
                   AND w.category = 'practice' AND w.timing_key = ANY($2)) AS weaned
       FROM breedings WHERE sow_id = $1`,
      [sowId, rules.WEANING_KEYS]
    );
    return rows;
  },
};

// Whether a record of `type` on `breedingId` may be created or changed right
// now (the sow's CURRENT gestation or lactation cycle only — see
// utils/vaccinationRules.js). Returns { error: {status, message} } or
// { refDate } for the record's timing-column windows.
const cycleAccess = async ({ sowId, breedingId, type, timingKey = null, scheduledDate = null }) => {
  const state = rules.sowStatusOf(await lifecycle.loadSowBreedings(sowId), manilaToday());
  const result = rules.writableCycle({ type, breedingId, timingKey, scheduledDate }, state);
  if (result.error) return { error: { status: 409, message: result.error } };
  return { refDate: result.refDate, status: result.status, cycle: state };
};

const recordOf = (row) => ({
  type: row.type,
  name: row.name,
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

  const { rows: sowRows } = await pool.query(`SELECT id, farm_id, archived FROM sows WHERE id = $1`, [
    breeding.sow_id,
  ]);
  const sow = sowRows[0] || null;

  if (breeding.farm_id !== caretaker.farm_id || !canSubmitHealthAssessment(sow, caretaker)) return null;
  return { caretaker, breeding, sow };
};

// Resolves the caller's active caretaker relationship and verifies a sow
// (with NO breeding cycle given — the sow-type-only "no cycle" creation
// path, see parseCreateBody's piglet-requires-breedingId rule) is both in
// their farm (and not archived). Returns { caretaker, sow } on success or null.
const resolveMySow = async (req, sowId) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;

  const { rows } = await pool.query(`SELECT id, farm_id, owner_id, archived FROM sows WHERE id = $1`, [
    sowId,
  ]);
  const sow = rows[0];
  if (!sow || sow.farm_id !== caretaker.farm_id || !canSubmitHealthAssessment(sow, caretaker)) return null;

  return { caretaker, sow };
};

// Resolves the caller's active caretaker relationship and verifies a single
// existing vaccination record both belongs to their farm and is for a sow of
// their farm. Returns { caretaker, current } on success or null.
const resolveMyOwnedRecord = async (req, recordId) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;

  const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM vaccination_records WHERE id = $1`, [
    recordId,
  ]);
  const current = rows[0];
  if (!current || current.farm_id !== caretaker.farm_id) return null;

  const { rows: sowRows } = await pool.query(`SELECT farm_id, archived FROM sows WHERE id = $1`, [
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
const insertRecord = async (body, { ownerId, farmId, sowId, breedingId, createdByUid = null }) => {
  const parsed = parseCreateBody(body);
  if (parsed.error) return { error: { status: 400, message: parsed.error } };
  const v = parsed.value;

  // Only the sow's current gestation/lactation cycle accepts new records.
  const access = await cycleAccess({ sowId, breedingId, type: v.type, timingKey: v.timingKey, scheduledDate: v.scheduledDate });
  if (access.error) return { error: access.error };
  // The pen cleaning / pen move / Weaning: one per pregnancy.
  if (breedingId && rules.isLockedPlan({ type: v.type, timingKey: v.timingKey, name: v.name })) {
    const { rows: existing } = await pool.query(
      `SELECT 1 FROM vaccination_records WHERE breeding_id = $1 AND type = $2 AND timing_key = $3
         AND lower(trim(name)) = lower(trim($4)) LIMIT 1`,
      [breedingId, v.type, v.timingKey, v.name]
    );
    if (existing.length > 0) {
      return { error: { status: 409, message: `She already has "${v.name.trim()}" for this pregnancy.` } };
    }
  }
  const asRecord = { type: v.type, name: v.name, timingKey: v.timingKey, scheduledDate: v.scheduledDate };
  // In gestation, an after-farrowing record waits for the actual farrowing
  // day for its date (and can't be recorded as done yet).
  const awaitingError = rules.awaitingFarrowingError({ ...asRecord, completing: v.isAdHoc }, access.status);
  if (awaitingError) return { error: { status: 400, message: awaitingError } };
  const dateError = v.isAdHoc
    ? rules.validateCompletedDate(v.completedDate, asRecord, access.refDate, manilaToday())
    : rules.validateScheduledDate(asRecord, access.refDate, manilaToday());
  if (dateError) return { error: { status: 400, message: dateError } };
  // Care given that isn't on the schedule: dated within her current stage.
  if (v.isAdHoc && !v.timingKey) {
    const givenError = rules.validateRecordGivenDate(v.completedDate, v.type, access.cycle, manilaToday());
    if (givenError) return { error: { status: 400, message: givenError } };
  }

  const { rows } = await pool.query(
    `INSERT INTO vaccination_records (
       farm_id, owner_id, sow_id, breeding_id, type, name, category, notes, timing_key,
       scheduled_date, completed, completed_date, completed_by, completion_notes, is_ad_hoc,
       created_by_uid, completed_by_uid
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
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
      createdByUid,
      // An already-done entry was done by whoever recorded it.
      v.isAdHoc ? createdByUid : null,
    ]
  );
  return { row: rows[0] };
};

// ── Owner notification: a caretaker recorded / planned / changed / removed
// care ("careUpdatedByCaretaker", action in data). Several plans added in a
// row (e.g. "Apply all") collapse into one unread notification with a count.

/** Pure: the notification payload. Exported for tests. */
const buildCareNotification = ({ action, caretakerName, caretakerUid, record, sowNumber }) => ({
  type: "careUpdatedByCaretaker",
  sowId: record.sow_id,
  data: {
    action,
    caretakerName: caretakerName || "",
    caretakerUid: caretakerUid || "",
    name: record.name || "",
    // Vaccine / medicine / practice — the bell shows its own icon.
    category: record.category || "",
    sowNumber: sowNumber || "",
    count: 1,
  },
});

const notifyCareChange = (req, caretaker, record, action) =>
  notifySafely(async () => {
    if (!caretaker?.owner_id || !record) return;
    const { rows: sowRows } = await pool.query(`SELECT tag_id FROM sows WHERE id = $1`, [record.sow_id]);
    const n = buildCareNotification({
      action,
      caretakerName: taskNotify().actingCaretakerName(req),
      caretakerUid: req.user.uid,
      record,
      sowNumber: sowRows?.[0]?.tag_id,
    });
    if (action === "planned") {
      const merged = await pool.query(
        `UPDATE notifications
         SET data = jsonb_set(data, '{count}', to_jsonb(COALESCE((data->>'count')::int, 1) + 1)), created_at = now()
         WHERE type = $1 AND owner_id = $2 AND sow_id = $3 AND NOT read
           AND data->>'action' = 'planned' AND data->>'caretakerUid' = $4
           AND created_at > now() - interval '10 minutes'
         RETURNING id`,
        [n.type, caretaker.owner_id, n.sowId, req.user.uid]
      );
      if (merged?.rowCount) return;
    }
    await pool.query(
      `INSERT INTO notifications (type, farm_id, owner_id, sow_id, data) VALUES ($1, $2, $3, $4, $5)`,
      [n.type, record.farm_id ?? caretaker.farm_id, caretaker.owner_id, n.sowId, JSON.stringify(n.data)]
    );
  });

// ── The Owner planned / changed / gave / undid / removed care: there is no
// "sow's caretaker" any more (caretakers work on the whole farm and see her
// care on her card); a plan given as a task tells its caretaker by that task.
// Kept as a no-op so the callers stay unchanged.
const notifyCaretakerOfOwnerCare = async () => {};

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
       WHERE farm_id = $1 AND sow_id IN (SELECT id FROM sows WHERE farm_id = $1 AND NOT archived)
       ORDER BY scheduled_date ASC NULLS LAST, created_at ASC`,
      [caretaker.farm_id]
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
        createdByUid: req.user.uid,
      });
      if (error) return res.status(error.status).json({ success: false, message: error.message });
      await notifyCaretakerOfOwnerCare(req, row, row.is_ad_hoc ? "recorded" : "planned");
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
      createdByUid: req.user.uid,
    });
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    await notifyCaretakerOfOwnerCare(req, row, row.is_ad_hoc ? "recorded" : "planned");
    res.status(201).json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save the record." });
  }
};

// ── "Use last cycle's plan" (Owner) ─────────────────────────────────────
// For each sow pregnant again (confirmed, not farrowed), what the Owner
// planned for her last FARROWED cycle — see rules.previousPlanSuggestions.

const previousPlans = {
  // Each current pregnancy paired with the sow's latest farrowed cycle before it.
  async loadPairs(req, breedingId = null) {
    const { rows } = await pool.query(
      `SELECT DISTINCT ON (cur.id) cur.id AS breeding_id, cur.sow_id,
         cur.expected_farrowing_date::text AS expected_farrowing_date,
         prev.id AS previous_breeding_id, prev.farrowing_date::text AS previous_farrowing_date
       FROM breedings cur
       JOIN breedings prev ON prev.sow_id = cur.sow_id AND prev.id <> cur.id
         AND prev.farrowing_date IS NOT NULL AND prev.breeding_date < cur.breeding_date
       WHERE cur.farm_id = $1 AND cur.owner_id = $2 AND NOT cur.completed
         AND cur.pregnancy_status = 'confirmed' AND ($3::text IS NULL OR cur.id = $3)
       ORDER BY cur.id, prev.farrowing_date DESC`,
      [req.farmId, req.user.uid, breedingId]
    );
    return rows;
  },
  async loadRecords(breedingIds) {
    const { rows } = await pool.query(
      `SELECT breeding_id, type, name, category, notes, timing_key, is_ad_hoc
       FROM vaccination_records WHERE breeding_id = ANY($1)`,
      [breedingIds]
    );
    return rows;
  },
};

const loadPreviousPlans = async (req, breedingId = null) => {
  const pairs = await previousPlans.loadPairs(req, breedingId);
  if (pairs.length === 0) return [];
  const rows = await previousPlans.loadRecords(pairs.flatMap((p) => [p.breeding_id, p.previous_breeding_id]));
  const byBreeding = {};
  for (const row of rows) {
    (byBreeding[row.breeding_id] ||= []).push({
      type: row.type,
      name: row.name,
      category: row.category,
      notes: row.notes || "",
      timingKey: row.timing_key ?? null,
      isAdHoc: row.is_ad_hoc,
    });
  }
  const today = manilaToday();
  return pairs
    .map((p) => ({
      breedingId: p.breeding_id,
      sowId: p.sow_id,
      previousFarrowingDate: p.previous_farrowing_date,
      items: rules.previousPlanSuggestions(
        byBreeding[p.previous_breeding_id] || [],
        byBreeding[p.breeding_id] || [],
        p.expected_farrowing_date,
        today
      ),
    }))
    .filter((p) => p.items.length > 0);
};

// GET /api/vaccination-records/previous-plans — Owner-only.
const listPreviousPlans = async (req, res) => {
  try {
    res.json({ success: true, plans: await loadPreviousPlans(req) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load last cycle's plans." });
  }
};

// POST /api/vaccination-records/previous-plans/:breedingId — Owner-only.
// Body { items: [{ type, timingKey, name }] } — the ticked ones (only items
// actually offered are planned). Each goes through the normal create rules.
const applyPreviousPlan = async (req, res) => {
  try {
    const picked = req.body?.items;
    if (!Array.isArray(picked) || picked.length === 0) {
      return res.status(400).json({ success: false, message: "Pick at least one plan." });
    }
    const [plan] = await loadPreviousPlans(req, req.params.breedingId);
    if (!plan) {
      return res.status(404).json({ success: false, message: "There's no plan from her last cycle to use." });
    }
    const wanted = new Set(picked.map((p) => rules.planKeyOf(p || {})));
    const records = [];
    const added = [];
    let skipped = 0;
    for (const item of plan.items) {
      if (!wanted.has(rules.planKeyOf(item))) continue;
      const { error, row } = await insertRecord(
        { ...item, breedingId: plan.breedingId },
        {
          ownerId: req.user.uid,
          farmId: req.farmId,
          sowId: plan.sowId,
          breedingId: plan.breedingId,
          createdByUid: req.user.uid,
        }
      );
      if (error) skipped++;
      else {
        records.push(serializeRecord(row));
        added.push(row);
      }
    }
    // One "planned N care items" for the caretaker, not one each.
    if (added.length > 0) await notifyCaretakerOfOwnerCare(req, added[0], "planned", added.length);
    res.status(201).json({ success: true, records, skipped });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to plan from her last cycle." });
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
      // Planning needs the Owner's Care Planning switch; recording care
      // given never does.
      const denied = careRules.createCareError(resolved.caretaker, body);
      if (denied) return res.status(403).json({ success: false, message: denied });

      const { error, row } = await insertRecord(body, {
        ownerId: breeding.owner_id,
        farmId: breeding.farm_id,
        sowId: breeding.sow_id,
        breedingId: breeding.id,
        createdByUid: req.user.uid,
      });
      if (error) return res.status(error.status).json({ success: false, message: error.message });
      await notifyCareChange(req, resolved.caretaker, row, row.is_ad_hoc ? "recorded" : "planned");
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
    const denied = careRules.createCareError(resolved.caretaker, body);
    if (denied) return res.status(403).json({ success: false, message: denied });

    const { error, row } = await insertRecord(body, {
      ownerId: sow.owner_id,
      farmId: sow.farm_id,
      sowId: sow.id,
      breedingId: null,
      createdByUid: req.user.uid,
    });
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    await notifyCareChange(req, resolved.caretaker, row, row.is_ad_hoc ? "recorded" : "planned");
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
/** A plan that isn't needed any more is kept as history only. */
const NOT_NEEDED_MESSAGE = "This plan isn't needed any more — it's kept in her history only.";

const applyRecordUpdate = async (body, current) => {
  if (current.not_needed_reason) return { error: { status: 409, message: NOT_NEEDED_MESSAGE } };
  const access = await cycleAccess({
    sowId: current.sow_id,
    breedingId: current.breeding_id,
    type: current.type,
    timingKey: current.timing_key,
    scheduledDate: current.scheduled_date,
  });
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
      const completedError =
        rules.validateCompletedDate(body.completedDate, recordOf(current), access.refDate, manilaToday()) ||
        // Not on the schedule: dated within her current stage.
        (current.timing_key
          ? null
          : rules.validateRecordGivenDate(body.completedDate, current.type, access.cycle, manilaToday()));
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
  if (body.scheduledDate !== undefined && current.linked_task) {
    // The task linked to this plan keeps the plan's date.
    await syncLinkedTaskDueDates(pool, { recordId: current.id });
    const refreshed = await pool.query(`SELECT ${SELECT_COLUMNS} FROM vaccination_records WHERE id = $1`, [current.id]);
    return { row: refreshed?.rows?.[0] ?? rows[0] };
  }
  return { row: rows[0] };
};

// PATCH /api/vaccination-records/:id — Owner-scoped.
const updateRecord = async (req, res) => {
  try {
    const current = await getOwned(req.params.id, req);
    if (!current) {
      return res.status(404).json({ success: false, message: "Record not found." });
    }
    if (rules.isLockedPlan(recordOf(current))) {
      return res.status(400).json({ success: false, message: rules.lockedPlanMessage(recordOf(current)) });
    }
    const { error, row } = await applyRecordUpdate(req.body || {}, current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    if (!current.linked_task?.assigned_to) await notifyCaretakerOfOwnerCare(req, row, "changed");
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
    // A plan the Owner gave as a task, or (without Care Planning) anyone
    // else's plan: only the Owner may change it.
    if (rules.isLockedPlan(recordOf(resolved.current))) {
      return res.status(400).json({ success: false, message: rules.lockedPlanMessage(recordOf(resolved.current)) });
    }
    const denied = careRules.changeCareError(resolved.caretaker, req.user.uid, resolved.current);
    if (denied) return res.status(403).json({ success: false, message: denied });
    const { error, row } = await applyRecordUpdate(req.body || {}, resolved.current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    await notifyCareChange(req, resolved.caretaker, row, "changed");
    res.json({ success: true, record: serializeRecord(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update the record." });
  }
};

// Shared Mark Done — sets completed=true + completion fields. `body` may
// optionally override completedDate/completedBy/completionNotes (mirrors
// MarkCompleteModal); otherwise defaults to today / the caller's own label.
// `exec` lets a task completion run it inside its own transaction.
// "Record as done" on a cycle that has ended: care that was given but never
// ticked can still be recorded (with its real date) — nothing else changes
// on a past cycle. Returns the access for it, or null.
const endedCycleAccess = async (current) => {
  if (current.completed || !current.breeding_id) return null;
  const { rows } = await pool.query(
    `SELECT completed, farrowing_date::text AS farrowing_date,
       expected_farrowing_date::text AS expected_farrowing_date
     FROM breedings WHERE id = $1`,
    [current.breeding_id]
  );
  const b = rows[0];
  if (!b || !b.completed) return null;
  return { refDate: b.farrowing_date || b.expected_farrowing_date, status: "ended" };
};

const applyComplete = async (req, current, exec = pool) => {
  if (current.not_needed_reason) return { error: { status: 409, message: NOT_NEEDED_MESSAGE } };
  let access = await cycleAccess({
    sowId: current.sow_id,
    breedingId: current.breeding_id,
    type: current.type,
    timingKey: current.timing_key,
    scheduledDate: current.scheduled_date,
  });
  if (access.error) {
    const ended = await endedCycleAccess(current);
    if (!ended) return { error: access.error };
    access = ended;
  }
  const awaitingError = rules.awaitingFarrowingError({ ...recordOf(current), completing: true }, access.status);
  if (awaitingError) return { error: { status: 400, message: awaitingError } };
  const today = manilaToday();
  // Defaults to today in Philippine time (not the server's UTC date).
  const completedDate =
    typeof req.body?.completedDate === "string" && req.body.completedDate ? req.body.completedDate : today;
  const completedError = rules.validateCompletedDate(completedDate, recordOf(current), access.refDate, today);
  if (completedError) return { error: { status: 400, message: completedError } };
  // Her Weaning done: piglets are weaned from 3 weeks old (same as the card).
  if (current.breeding_id && rules.isWeaningPlan(recordOf(current))) {
    const { rows: litter } = await exec.query(
      `SELECT (farrowing_date + 21)::text AS wean_from FROM breedings WHERE id = $1 AND farrowing_date IS NOT NULL`,
      [current.breeding_id]
    );
    const weanFrom = litter[0]?.wean_from;
    if (weanFrom && completedDate < weanFrom) {
      return { error: { status: 400, message: `Weaning can be recorded from Day 21 (${readableDate(weanFrom)}).` } };
    }
  }
  const completedBy =
    typeof req.body?.completedBy === "string" && req.body.completedBy.trim()
      ? req.body.completedBy.trim()
      : actionByLabel(req);
  const completionNotes =
    typeof req.body?.completionNotes === "string" && req.body.completionNotes.trim()
      ? req.body.completionNotes.trim()
      : null;

  const { rows } = await exec.query(
    `UPDATE vaccination_records
     SET completed = true, completed_date = $1, completed_by = $2, completion_notes = $3,
       completed_by_uid = $5, updated_at = now()
     WHERE id = $4 RETURNING ${SELECT_COLUMNS}`,
    [completedDate, completedBy, completionNotes, current.id, req.user?.uid ?? null]
  );
  // Moved to the farrowing pen: the pen she is in now (optional).
  const pen = cleanPen(req.body?.pen);
  if (pen && current.breeding_id && rules.isPenTransfer(recordOf(current))) {
    await moveIn(exec, current.breeding_id, pen, completedDate);
  }
  // Weaning done: her litter is weaned on that day.
  if (current.breeding_id && rules.isWeaningPlan(recordOf(current))) {
    await exec.query(
      `UPDATE breedings SET weaned_on = $1::date, litter_end_reason = 'weaned', updated_at = now()
       WHERE id = $2 AND farrowing_date IS NOT NULL AND farrowing_date < $1::date`,
      [completedDate, current.breeding_id]
    );
  }
  return { row: rows[0] };
};

/** Undoing her Weaning: only while she hasn't been bred since (one cycle at
 *  a time). Null when allowed, else the error. */
const weaningUndoError = async (current) => {
  const { rows } = await pool.query(
    `SELECT 1 FROM breedings b JOIN breedings b2 ON b2.sow_id = b.sow_id AND b2.id <> b.id
     WHERE b.id = $1 AND b2.breeding_date > b.farrowing_date LIMIT 1`,
    [current.breeding_id]
  );
  return rows.length > 0
    ? { status: 409, message: "She has been bred since her weaning, so the weaning can't be undone." }
    : null;
};

// Shared Undo — reverts to planned (mirrors Figma's handleUndo exactly: all
// three completion fields are cleared, not just `completed`).
const applyUndo = async (current, exec = pool) => {
  // Her Weaning: undone while she hasn't been bred since — her litter is
  // nursing again.
  const weaning = Boolean(current.breeding_id) && rules.isWeaningPlan(recordOf(current));
  if (weaning) {
    const error = await weaningUndoError(current);
    if (error) return { error };
  } else {
    const access = await cycleAccess({
      sowId: current.sow_id,
      breedingId: current.breeding_id,
      type: current.type,
      timingKey: current.timing_key,
      scheduledDate: current.scheduled_date,
    });
    if (access.error) return { error: access.error };
  }
  const id = current.id;
  // Her move undone: her pen as before.
  if (current.breeding_id && rules.isPenTransfer(recordOf(current))) await undoMoveIn(exec, current.breeding_id);
  if (weaning) {
    await exec.query(`UPDATE breedings SET weaned_on = NULL, litter_end_reason = NULL, updated_at = now() WHERE id = $1`, [
      current.breeding_id,
    ]);
  }
  const { rows } = await exec.query(
    `UPDATE vaccination_records
     SET completed = false, completed_date = NULL, completed_by = NULL, completion_notes = NULL,
       completed_by_uid = NULL, updated_at = now()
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
    let saved = row;
    if (!current.linked_task?.assigned_to) await notifyCaretakerOfOwnerCare(req, row, "recorded");
    if (current.linked_task && !current.linked_task.completed) {
      // The Owner did it: the caretaker's task for this plan is done too.
      const task = await completeLinkedTask(pool, current.id, null);
      saved = { ...row, linked_task: { ...current.linked_task, completed: true } };
      if (task?.assigned_to) {
        await notifySafely(() =>
          taskNotify().notifyCaretaker(task.assigned_to, task.farm_id, "taskCompletedByOwner", {
            taskTitle: task.title,
            sowId: task.sow_id,
            taskId: task.id,
            taskCategory: "vaccination",
            taskAction: "vaccination_record",
            careCategory: current.category,
          })
        );
      }
    }
    res.json({ success: true, record: serializeRecord(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to mark the record as done." });
  }
};

// POST /api/vaccination-records/mine/:id/complete — Caretaker-only.
/** The pen cleaning / pen move is done by whoever farrows her — a caretaker
 *  only when the Owner handed her farrowing to them (or gave it to them as a
 *  task earlier). Null when allowed, else the message. */
const penPrepError = async (caretaker, current) => {
  if (!rules.isPenPrep(recordOf(current))) return null;
  if (current.linked_task && current.linked_task.assigned_to === caretaker.id) return null;
  const { rows } = await pool.query(`SELECT farrowing_caretaker_id FROM breedings WHERE id = $1`, [
    current.breeding_id,
  ]);
  if (rows[0]?.farrowing_caretaker_id === caretaker.id) return null;
  return "The Owner farrows her, so the Owner does this.";
};

/** Planned care is done only by the caretaker it was given to (or the
 *  Owner): not given to anyone, it's the Owner's; given to another caretaker,
 *  it's theirs. (Pen cleaning / moving follow penPrepError instead.) Null
 *  when allowed, else the message. */
const notGivenError = (caretaker, current) => {
  if (rules.isPenPrep(recordOf(current))) return null;
  const task = current.linked_task;
  if (task && task.assigned_to === caretaker.id) return null;
  // Care they recorded themselves (e.g. given to a sick sow): theirs.
  if (!task && caretaker.caretaker_uid && current.created_by_uid === caretaker.caretaker_uid) return null;
  if (task && task.assigned_to) return `This is given to ${task.assignee_name || "another caretaker"}.`;
  return "The Owner does this — or gives it to a caretaker.";
};

const completeMyRecord = async (req, res) => {
  try {
    const resolved = await resolveMyOwnedRecord(req, req.params.id);
    if (!resolved) return res.status(404).json({ success: false, message: "Record not found." });
    const notMine = (await penPrepError(resolved.caretaker, resolved.current)) || notGivenError(resolved.caretaker, resolved.current);
    if (notMine) return res.status(403).json({ success: false, message: notMine });
    const { error, row } = await applyComplete(req, resolved.current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    const current = resolved.current;
    let saved = row;
    // Done (the pen cleaned / she's moved / care given): the Owner hears it
    // (a task says so itself).
    if (!current.linked_task) {
      const isPen = rules.isPenPrep(recordOf(current));
      await notifyCareChange(
        req,
        resolved.caretaker,
        row,
        isPen ? (rules.isPenCleaning(recordOf(current)) ? "cleaned" : "moved") : "recorded"
      );
    }
    if (current.linked_task && !current.linked_task.completed) {
      // Done from the Health page: the task for this plan is done too.
      const task = await completeLinkedTask(pool, current.id, req.user.uid);
      saved = { ...row, linked_task: { ...current.linked_task, completed: true } };
      if (task) {
        await notifySafely(() =>
          taskNotify().notifyOwner(task.owner_id, task.farm_id, "taskCompleted", {
            caretakerName: taskNotify().actingCaretakerName(req),
            taskTitle: task.title,
            sowId: task.sow_id,
            taskId: task.id,
            taskCategory: "vaccination",
            taskAction: "vaccination_record",
            careCategory: current.category,
          })
        );
      }
    }
    res.json({ success: true, record: serializeRecord(saved) });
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
    let saved = row;
    if (!current.linked_task?.assigned_to) await notifyCaretakerOfOwnerCare(req, row, "undone");
    if (current.linked_task?.completed) {
      // Undone: the task for this plan is open again.
      const task = await reopenLinkedTask(pool, current.id);
      saved = { ...row, linked_task: { ...current.linked_task, completed: false } };
      if (task?.assigned_to) {
        await notifySafely(() =>
          taskNotify().notifyCaretaker(task.assigned_to, task.farm_id, "taskReopenedByOwner", {
            taskTitle: task.title,
            sowId: task.sow_id,
            taskId: task.id,
            taskCategory: "vaccination",
            taskAction: "vaccination_record",
            careCategory: current.category,
          })
        );
      }
    }
    res.json({ success: true, record: serializeRecord(saved) });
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
    const notMine = await penPrepError(resolved.caretaker, resolved.current);
    if (notMine) return res.status(403).json({ success: false, message: notMine });
    // Only their own completion (the Owner can undo anyone's).
    const denied = careRules.undoCareError(req.user.uid, resolved.current);
    if (denied) return res.status(403).json({ success: false, message: denied });
    const { error, row } = await applyUndo(resolved.current);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    const current = resolved.current;
    let saved = row;
    // Not done after all: the Owner hears it (a task says so itself).
    if (!current.linked_task) await notifyCareChange(req, resolved.caretaker, row, "undone");
    if (current.linked_task?.completed) {
      const task = await reopenLinkedTask(pool, current.id);
      saved = { ...row, linked_task: { ...current.linked_task, completed: false } };
      if (task) {
        await notifySafely(() =>
          taskNotify().notifyOwner(task.owner_id, task.farm_id, "taskReopened", {
            caretakerName: taskNotify().actingCaretakerName(req),
            taskTitle: task.title,
            sowId: task.sow_id,
            taskId: task.id,
            taskCategory: "vaccination",
            taskAction: "vaccination_record",
            careCategory: current.category,
          })
        );
      }
    }
    res.json({ success: true, record: serializeRecord(saved) });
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
    if (current.not_needed_reason) return res.status(409).json({ success: false, message: NOT_NEEDED_MESSAGE });
    if (rules.isLockedPlan(recordOf(current))) {
      return res.status(400).json({ success: false, message: rules.lockedPlanMessage(recordOf(current)) });
    }
    const access = await cycleAccess({
    sowId: current.sow_id,
    breedingId: current.breeding_id,
    type: current.type,
    timingKey: current.timing_key,
    scheduledDate: current.scheduled_date,
  });
    if (access.error) return res.status(access.error.status).json({ success: false, message: access.error.message });
    const result = await pool.query(
      `DELETE FROM vaccination_records WHERE id = $1 AND farm_id = $2 AND owner_id = $3`,
      [req.params.id, req.farmId, req.user.uid]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Record not found." });
    }
    if (!current.linked_task?.assigned_to) await notifyCaretakerOfOwnerCare(req, current, "deleted");
    // Its task was deleted with it (ON DELETE CASCADE): tell the caretaker.
    const task = current.linked_task;
    if (task?.assigned_to) {
      await notifySafely(() =>
        taskNotify().notifyCaretaker(task.assigned_to, current.farm_id, "taskDeletedByOwner", {
          taskTitle: task.title,
          sowId: current.sow_id,
          taskCategory: "vaccination",
          taskAction: "vaccination_record",
          careCategory: current.category,
        })
      );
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
    if (resolved.current.not_needed_reason) return res.status(409).json({ success: false, message: NOT_NEEDED_MESSAGE });
    if (rules.isLockedPlan(recordOf(resolved.current))) {
      return res.status(400).json({ success: false, message: rules.lockedPlanMessage(recordOf(resolved.current)) });
    }
    // A plan the Owner gave as a task, or (without Care Planning) anyone
    // else's plan: only the Owner may delete it.
    const denied = careRules.changeCareError(resolved.caretaker, req.user.uid, resolved.current);
    if (denied) return res.status(403).json({ success: false, message: denied });
    const c = resolved.current;
    const access = await cycleAccess({
    sowId: c.sow_id,
    breedingId: c.breeding_id,
    type: c.type,
    timingKey: c.timing_key,
    scheduledDate: c.scheduled_date,
  });
    if (access.error) return res.status(access.error.status).json({ success: false, message: access.error.message });
    const result = await pool.query(`DELETE FROM vaccination_records WHERE id = $1`, [req.params.id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Record not found." });
    }
    await notifyCareChange(req, resolved.caretaker, c, "deleted");
    const task = c.linked_task;
    if (task) {
      await notifySafely(() =>
        taskNotify().notifyOwner(resolved.caretaker.owner_id, c.farm_id, "taskDeleted", {
          caretakerName: taskNotify().actingCaretakerName(req),
          taskTitle: task.title,
          sowId: c.sow_id,
          taskCategory: "vaccination",
          taskAction: "vaccination_record",
          careCategory: c.category,
        })
      );
    }
    res.json({ success: true, message: "Record deleted." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete the record." });
  }
};

// GET /api/vaccination-records/linkable[?sowId=…][&taskId=…] — Owner-scoped.
// The plans a caretaker task can be made for — one sow's, or (no sowId) the
// whole farm's: open, in the sow's current gestation/lactation cycle, and
// without a task yet (`taskId` = the task being edited keeps its own plan
// listed). Plans still waiting for farrowing (no date yet) are included so
// Create Task can show them as "after she farrows"; a task needs a dated one
// (createTask checks).
const listLinkableRecords = async (req, res) => {
  try {
    const sowId = typeof req.query?.sowId === "string" && req.query.sowId ? req.query.sowId : null;
    const taskId = typeof req.query?.taskId === "string" ? req.query.taskId : null;
    if (sowId) {
      const { rows: sowRows } = await pool.query(`SELECT id, farm_id, owner_id FROM sows WHERE id = $1`, [sowId]);
      const sow = sowRows[0];
      if (!sow || !inFarm(sow, req)) return res.status(404).json({ success: false, message: "Sow not found." });
    }

    const { rows } = await pool.query(
      `SELECT ${SELECT_COLUMNS} FROM vaccination_records
       WHERE farm_id = $1 AND NOT completed AND not_needed_reason IS NULL
         ${sowId ? "AND sow_id = $2" : ""}
       ORDER BY scheduled_date ASC NULLS LAST, created_at ASC`,
      sowId ? [req.farmId, sowId] : [req.farmId]
    );
    // Each sow's own lifecycle decides which of her cycles is current.
    const states = new Map();
    for (const id of new Set(rows.map((row) => row.sow_id))) {
      states.set(id, rules.sowStatusOf(await lifecycle.loadSowBreedings(id), manilaToday()));
    }
    const records = rows.filter(
      (row) =>
        !rules.writableCycle(
          { type: row.type, breedingId: row.breeding_id, timingKey: row.timing_key, scheduledDate: row.scheduled_date },
          states.get(row.sow_id)
        ).error &&
        (!row.linked_task || row.linked_task.id === taskId) &&
        // Whoever farrows her does these — not given as a task.
        (!rules.isPenPrep(recordOf(row)) || row.linked_task?.id === taskId)
    );
    res.json({ success: true, records: records.map(serializeRecord) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load the sow's plans." });
  }
};

/** A record row (same columns as every read) by id, locked for the caller's
 *  transaction — used by a linked task's complete / undo. */
const loadRecordForUpdate = async (exec, id) => {
  const result = await exec.query(`SELECT ${SELECT_COLUMNS} FROM vaccination_records WHERE id = $1 FOR UPDATE`, [id]);
  return result?.rows?.[0] ?? null;
};

module.exports = {
  listPreviousPlans,
  applyPreviousPlan,
  previousPlans,
  listLinkableRecords,
  cycleAccess,
  applyComplete,
  applyUndo,
  loadRecordForUpdate,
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
  buildCareNotification,
  serializeRecord,
  // stubbed by tests (no database)
  lifecycle,
  endedCycleAccess,
};
