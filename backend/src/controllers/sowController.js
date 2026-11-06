const { pool } = require("../config/postgres");
const {
  MIN_GESTATION_DAYS,
  MAX_GESTATION_DAYS
} = require("../utils/gestation");
const { findMyActiveCaretaker, canViewSow } = require("../utils/caretakerAccess");
const { manilaToday } = require("../utils/gestation");
const { ARCHIVED_REASON, endPregnancy } = require("../utils/pregnancyLoss");
const { OPEN_PLAN_SQL, restoreNotNeeded } = require("../utils/careNotNeeded");
const { setAsideTasks, bringBackTasks, correctionNote } = require("../utils/setAside");
const { parseIdentification, serializeIdentification } = require("../utils/identification");

// Archiving a sow (died, sold) ends a pregnancy she's in — confirmed or
// waiting for her check — so it doesn't keep running: kept as a failed
// breeding, her open plans and reminders stop. Restoring her later finds it
// under Needs Rebreeding. Kept on an object so tests can stub it.
const archiveEffects = {
  /** Her not-done tasks (anyone's) — she left the farm. Not her piglets'
   *  care still to do: they're still on the farm (bottle-fed, another sow). */
  async removeOpenTasks(sowId, farmId) {
    // Set aside (kept whole), so Restore puts them back.
    return setAsideTasks(
      pool,
      "sow-archived",
      `farm_id = $2 AND sow_id = $3
         AND NOT EXISTS (SELECT 1 FROM vaccination_records v
                         WHERE v.id = tasks.vaccination_record_id AND v.type = 'piglet' AND ${OPEN_PLAN_SQL("v")})`,
      [farmId, sowId]
    );
  },
  /** How she was before archiving — her caretaker and the pregnancy it
   *  ends — so Restore can bring them back. */
  async snapshotBeforeArchive(current) {
    const { rows } = await pool.query(
      `SELECT id, pregnancy_status, breeding_attempts, farrowing_caretaker_id, pregnancy_decided_by_uid,
         pregnancy_decided_by_name, pregnancy_decided_by_role, pregnancy_decided_at
       FROM breedings
       WHERE sow_id = $1 AND farm_id = $2 AND NOT completed AND pregnancy_status IN ('pending', 'confirmed')`,
      [current.id, current.farm_id]
    );
    await pool.query(`UPDATE sows SET archive_snapshot = $2 WHERE id = $1`, [
      current.id,
      JSON.stringify({ assignedTo: current.assigned_to ?? null, status: current.status ?? null, breedings: rows }),
    ]);
  },
  /** Restored: everything archiving took away comes back — the pregnancy it
   *  ended (if nothing newer happened since), its plans and tasks, her
   *  caretaker (if still on the farm). A note stays in her history. */
  async restoreEverything(sowId, farmId, actor) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: sowRows } = await client.query(`SELECT archive_snapshot FROM sows WHERE id = $1`, [sowId]);
      const snap = sowRows[0]?.archive_snapshot ?? null;
      for (const before of snap?.breedings ?? []) {
        const { rows } = await client.query(
          `SELECT b.pregnancy_status, b.breeding_attempts,
             EXISTS (SELECT 1 FROM breedings n WHERE n.sow_id = b.sow_id AND n.id <> b.id AND n.created_at > b.created_at) AS newer
           FROM breedings b WHERE b.id = $1`,
          [before.id]
        );
        const now = rows[0];
        const attempts = Array.isArray(now?.breeding_attempts) ? now.breeding_attempts : [];
        const endedByArchive = attempts[attempts.length - 1]?.lostReason === ARCHIVED_REASON;
        if (!now || now.pregnancy_status !== "unsuccessful" || !endedByArchive || now.newer) continue;
        await client.query(
          `UPDATE breedings SET pregnancy_status = $2, breeding_attempts = $3, farrowing_caretaker_id = $4,
             pregnancy_decided_by_uid = $5, pregnancy_decided_by_name = $6, pregnancy_decided_by_role = $7,
             pregnancy_decided_at = $8, corrections = corrections || $9::jsonb, updated_at = now()
           WHERE id = $1`,
          [
            before.id,
            before.pregnancy_status,
            JSON.stringify(before.breeding_attempts ?? []),
            before.farrowing_caretaker_id ?? null,
            before.pregnancy_decided_by_uid ?? null,
            before.pregnancy_decided_by_name ?? null,
            before.pregnancy_decided_by_role ?? null,
            before.pregnancy_decided_at ?? null,
            correctionNote("restored", actor),
          ]
        );
        await restoreNotNeeded(client, { breedingId: before.id, reasons: ["sow-archived"] });
      }
      // Her own plans (after farrowing, between cycles) and every task set aside.
      await client.query(
        `UPDATE vaccination_records v SET not_needed_reason = NULL, updated_at = now()
         WHERE v.sow_id = $1 AND v.type = 'sow' AND v.not_needed_reason IN ('sow-died', 'sow-archived')
           AND (v.breeding_id IS NULL
                OR EXISTS (SELECT 1 FROM breedings b WHERE b.id = v.breeding_id AND b.completed))`,
        [sowId]
      );
      await bringBackTasks(client, `s.sow_id = $1 AND s.reason IN ('sow-archived', 'sow-died')`, [sowId]);
      // Her caretaker, if still active on this farm.
      if (snap?.assignedTo) {
        await client.query(
          `UPDATE sows SET assigned_to = $2 WHERE id = $1 AND assigned_to IS NULL
             AND EXISTS (SELECT 1 FROM caretakers c WHERE c.id = $2 AND c.farm_id = $3 AND c.status = 'active')`,
          [sowId, snap.assignedTo, farmId]
        );
      }
      if (snap?.status) await client.query(`UPDATE sows SET status = $2 WHERE id = $1`, [sowId, snap.status]);
      await client.query(
        `UPDATE sows SET archive_snapshot = NULL, corrections = corrections || $2::jsonb WHERE id = $1`,
        [sowId, correctionNote("restored", actor)]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
  /** Her own plans not done yet (after farrowing, between cycles): not
   *  needed — she died / left. Kept in her history. */
  async setHerPlansNotNeeded(sowId, reason) {
    const { rows } = await pool.query(
      `UPDATE vaccination_records SET not_needed_reason = $2, updated_at = now()
       WHERE sow_id = $1 AND type = 'sow' AND ${OPEN_PLAN_SQL("vaccination_records")}
       RETURNING id`,
      [sowId, reason]
    );
    return rows.length;
  },
  /** Restored: her own plans set aside when she was archived are back —
   *  not a pregnancy archiving ended (that stays a failed breeding). */
  async restoreHerPlans(sowId) {
    const { rowCount } = await pool.query(
      `UPDATE vaccination_records v SET not_needed_reason = NULL, updated_at = now()
       WHERE v.sow_id = $1 AND v.type = 'sow' AND v.not_needed_reason IN ('sow-died', 'sow-archived')
         AND (v.breeding_id IS NULL
              OR EXISTS (SELECT 1 FROM breedings b WHERE b.id = v.breeding_id AND b.completed))`,
      [sowId]
    );
    return rowCount ?? 0;
  },
  async endActivePregnancies(sowId, farmId, decidedBy) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT id, breeding_attempts FROM breedings
         WHERE sow_id = $1 AND farm_id = $2 AND NOT completed AND pregnancy_status IN ('pending', 'confirmed')`,
        [sowId, farmId]
      );
      for (const breeding of rows) {
        await endPregnancy(client, breeding, { lostDate: manilaToday(), lostReason: ARCHIVED_REASON, decidedBy }, "id");
      }
      await client.query("COMMIT");
      return rows.length;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
};

/** Why a sow left the farm (sows.archive_reason). */
const ARCHIVE_REASONS = ["sold", "culled", "died", "other"];
/** What happened (sows.archive_why, optional) — the choices for each reason.
 *  Same as the apps (archiveReason.ts / archive_reason.dart). */
const ARCHIVE_WHYS = {
  died: ["sick", "birth", "injured", "heat", "unknown", "other"],
  culled: ["old", "small-litters", "not-pregnant", "legs", "sick", "other"],
};

const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);
// A DATE column read with SELECT * comes back as local midnight: its own
// year / month / day, as YYYY-MM-DD.
const toDateOnly = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const isUniqueViolation = (error) => error && error.code === "23505";
const isForeignKeyViolation = (error) => error && error.code === "23503";

// Runs `fn(client)` inside BEGIN/COMMIT, rolling back on any failure.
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

// A row belongs to the request's active farm. farm_id is the scoping
// mechanism; the owner_id check is defense-in-depth (resolveFarm already
// proved req.farmId is an active farm owned by the caller).
const inFarm = (row, req) =>
  row && row.farm_id === req.farmId && row.owner_id === req.user.uid;

// Pure: a sow may only be assigned to a caretaker who (a) belongs to the same
// farm as the request and (b) is currently "active" — a pending or declined
// caretaker can never receive a sow assignment. `row` is a row from
// PostgreSQL's caretakers table (farm_id/owner_id/status columns) — this is
// the table sows.assigned_to's foreign key actually targets, so assignment
// validation must read it, not Firestore's caretakers collection (which
// caretakerController.js, not yet migrated, still writes to — see this
// migration's report for the consequence).
const isAssignableCaretaker = (row, req) =>
  Boolean(row) &&
  row.farm_id === req.farmId &&
  row.owner_id === req.user.uid &&
  row.status === "active";

const assertAssignableCaretaker = async (caretakerId, req) => {
  const { rows } = await pool.query(
    `SELECT farm_id, owner_id, status FROM caretakers WHERE id = $1`,
    [caretakerId]
  );
  return isAssignableCaretaker(rows[0], req);
};

// Pure: sows already scoped to one farm, filtered to only those assigned to
// `caretakerId`. No longer used internally by getMySows (the SQL query below
// filters by assigned_to directly), but kept exported — myHomeEndpoints.test.js
// (shared across sow/breeding/health-assessment controllers) still tests it.
const filterMySows = (sows, caretakerId) =>
  sows.filter((s) => s.assignedTo === caretakerId);

// ── Owner-assigns-sow-to-Caretaker notification ─────────────────────────────
// One-shot, per-assignment-event notification for the assigned Caretaker.
// notificationController.js is now PostgreSQL-only for notification storage,
// so this writes to the same notifications table it reads. No event_key:
// this is a one-shot action-event, not a lazily-regenerated reminder — a
// genuine reassignment is a new event and should notify again.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a Caretaker-facing sow-assignment event.
 *  Exported for tests. */
const buildCaretakerNotification = (type, fields) => {
  // A task that moved to them with the sow (same shape as taskController's).
  if (type === "taskAssigned") {
    return {
      type,
      sowId: fields.sowId ?? null,
      breedingId: null,
      taskId: fields.taskId ?? null,
      healthAssessmentId: null,
      data: { taskTitle: fields.taskTitle || "" },
    };
  }
  if (type !== "sowAssigned" && type !== "sowUnassigned") return null;
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: {
      tagId: fields.tagId || "",
      ...(type === "sowUnassigned" && fields.movedTasks > 0 ? { movedTasks: fields.movedTasks } : {}),
      // Archived (she left the farm), and why — "AYUN was archived (Sold)".
      ...(type === "sowUnassigned" && fields.archived
        ? { archived: true, archiveReason: fields.archiveReason ?? null }
        : {}),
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

// Pure: a sow-assignment notification fires only when `assignedTo` is part of
// the update AND actually changes to a different, real caretaker id — never
// on an unrelated edit (assignedTo untouched, `next === undefined`), and
// never on a no-op re-save of the same assignee. `next === null` (unassign)
// never notifies either — there is no one to tell. Exported for tests.
const shouldNotifyAssignment = (previous, next) =>
  Boolean(next) && next !== previous;

// Validates the optional "previous gestation record" field. `undefined` means
// "leave as-is" (caller didn't send the field); `null`/`""` clears it; a valid
// integer in the same [105, 125] range breeding.gestationDays already accepts
// sets it. Returns { skip: true }, { value }, or { error }.
const parsePreviousGestationDays = (raw) => {
  if (raw === undefined) return { skip: true };
  if (raw === null || raw === "") return { value: null };
  const n = Number(raw);
  if (!Number.isInteger(n) || n < MIN_GESTATION_DAYS || n > MAX_GESTATION_DAYS) {
    return {
      error: `previousGestationDays must be an integer between ${MIN_GESTATION_DAYS} and ${MAX_GESTATION_DAYS}.`
    };
  }
  return { value: n };
};

// Shape returned to clients — matches the Sow type used by the Sow2Track Web UI
// (web/src/lib/types.ts).
const serializeSow = (row) => ({
  id: row.id,
  tagId: row.tag_id,
  // How she's identified (ear tag / ear notch / name; null = not set yet),
  // how she looks (with a name) and where she is now.
  ...serializeIdentification(row),
  breed: row.breed,
  weight: row.weight,
  status: row.status,
  notes: row.notes,
  previousGestationDays: row.previous_gestation_days ?? null,
  archived: row.archived,
  archivedAt: toISO(row.archived_at),
  // Why she left the farm (sold / culled / died / other) — null when not
  // archived, or archived before reasons were asked.
  archiveReason: row.archive_reason ?? null,
  // Archived: a note in the farmer's words (required for "Other").
  archiveNote: row.archive_note ?? null,
  // The day she died / was sold / culled / left (YYYY-MM-DD) — null when
  // archived before it was asked (archivedAt is that day then).
  leftOn: row.left_on instanceof Date ? toDateOnly(row.left_on) : row.left_on ?? null,
  // What happened (died / culled), optional.
  archiveWhy: row.archive_why ?? null,
  // Archived: what Restore brings back — her caretaker, the pregnancies
  // archiving ended ({ id, status }).
  restoreInfo: row.archive_snapshot
    ? {
        caretakerId: row.archive_snapshot.assignedTo ?? null,
        pregnancies: (row.archive_snapshot.breedings ?? []).map((b) => ({ id: b.id, status: b.pregnancy_status })),
      }
    : null,
  // "Restored by …" notes for her history.
  corrections: Array.isArray(row.corrections) ? row.corrections : [],
  assignedTo: row.assigned_to ?? null,
  farmId: row.farm_id,
  ownerId: row.owner_id,
  createdAt: toISO(row.created_at),
});

// GET /api/sows — every sow in the request's active farm.
const getSows = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM sows WHERE farm_id = $1 ORDER BY created_at DESC`,
      [req.farmId]
    );
    res.json({ success: true, sows: rows.map(serializeSow) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load sows." });
  }
};

// GET /api/sows/mine — Caretaker-only. Every sow assigned to the CALLER's own
// (active) caretaker relationship. The caretaker id is resolved server-side
// from the verified uid — never accepted from the client.
const getMySows = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account."
      });
    }

    const { rows } = await pool.query(
      `SELECT * FROM sows WHERE farm_id = $1 AND NOT archived ORDER BY created_at DESC`,
      [caretaker.farm_id]
    );

    res.json({ success: true, sows: rows.map(serializeSow) });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to load your assigned sows."
    });
  }
};

// Shape returned by the farm-wide Caretaker visibility endpoints below —
// serializeSow's shape plus a backend-derived assignmentStatus/assignedToName
// so the client never has to infer assignment from a raw assignedTo id.
const serializeFarmVisibleSow = (row) => ({
  ...serializeSow(row),
  assignmentStatus: row.assignment_status,
  assignedToName: row.assigned_to_name ?? null,
});

// Shared by getFarmVisibleSows/getFarmVisibleSowById — annotates every row
// with assignment_status ("mine" | "other" | "unassigned") and, only when
// assigned to someone else, that caretaker's display name (falling back to
// the local part of their email when no display name is set yet). Never
// exposes the other caretaker's email or any other identity detail.
const FARM_VISIBLE_SOW_COLUMNS = `s.*,
  CASE
    WHEN s.assigned_to = $2 THEN 'mine'
    WHEN s.assigned_to IS NULL THEN 'unassigned'
    ELSE 'other'
  END AS assignment_status,
  CASE
    WHEN s.assigned_to IS NOT NULL AND s.assigned_to != $2
    THEN COALESCE(u.display_name, split_part(c.email, '@', 1))
    ELSE NULL
  END AS assigned_to_name`;
const FARM_VISIBLE_SOW_JOIN = `FROM sows s
  LEFT JOIN caretakers c ON c.id = s.assigned_to
  LEFT JOIN users u ON u.uid = c.caretaker_uid`;

// GET /api/sows/farm-visible — Caretaker-only. Every non-archived sow in the
// CALLER's own farm (canViewSow — caretakers work on the whole farm). Same
// rows as /sows/mine, kept for its annotated response shape. The caretaker's farm is
// always resolved server-side from their verified uid, never from a
// client-supplied farm id.
const getFarmVisibleSows = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    const { rows } = await pool.query(
      `SELECT ${FARM_VISIBLE_SOW_COLUMNS}
       ${FARM_VISIBLE_SOW_JOIN}
       WHERE s.farm_id = $1 AND NOT s.archived
       ORDER BY s.created_at DESC`,
      [caretaker.farm_id, caretaker.id]
    );

    res.json({
      success: true,
      sows: rows.filter((row) => canViewSow(row, caretaker)).map(serializeFarmVisibleSow),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load sows." });
  }
};

// GET /api/sows/farm-visible/:id — Caretaker-only. One sow, read-only, only
// when it is in the caller's own farm, not archived, AND assigned to them
// (same canViewSow rule as above). Exposes no mutation capability; this is a
// read path only. Queries by id across all farms and then checks canViewSow
// on the result (rather than filtering in the WHERE clause) so a wrong-farm,
// unassigned, assigned-to-someone-else, or nonexistent id all produce the
// identical 404, never leaking whether the sow exists.
const getFarmVisibleSowById = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    // Not FARM_VISIBLE_SOW_COLUMNS: that constant hardcodes caretaker.id at
    // $2 (matching getFarmVisibleSows' $1=farm_id, $2=caretaker.id order).
    // This query has no farm_id parameter at all (farm membership is checked
    // via canViewSow below, not the WHERE clause), so caretaker.id is $1
    // here instead — reusing the shared constant as-is previously left $1
    // bound to nothing in this query, which PostgreSQL rejects with
    // "could not determine data type of parameter $1" on every call.
    const { rows } = await pool.query(
      `SELECT s.*,
         CASE
           WHEN s.assigned_to = $1 THEN 'mine'
           WHEN s.assigned_to IS NULL THEN 'unassigned'
           ELSE 'other'
         END AS assignment_status,
         CASE
           WHEN s.assigned_to IS NOT NULL AND s.assigned_to != $1
           THEN COALESCE(u.display_name, split_part(c.email, '@', 1))
           ELSE NULL
         END AS assigned_to_name
       ${FARM_VISIBLE_SOW_JOIN}
       WHERE s.id = $2`,
      [caretaker.id, req.params.id]
    );
    const row = rows[0];

    if (!row || !canViewSow(row, caretaker)) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }

    res.json({ success: true, sow: serializeFarmVisibleSow(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load sow." });
  }
};

// GET /api/sows/:id — one sow, only if it belongs to the active farm.
const getSowById = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM sows WHERE id = $1`, [req.params.id]);
    const row = rows[0];

    if (!row || !inFarm(row, req)) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }

    res.json({ success: true, sow: serializeSow(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load sow." });
  }
};

// POST /api/sows — register a new sow in the active farm. Duplicate tag-id
// detection (case-insensitive, per farm) is enforced by the database's
// uq_sow_tag_per_farm unique index on (farm_id, lower(tag_id)) — catching its
// violation here is race-free, unlike a separate pre-check query would be.
const createSow = async (req, res) => {
  try {
    const body = req.body || {};
    const tagId = typeof body.tagId === "string" ? body.tagId.trim() : "";
    const breed = typeof body.breed === "string" ? body.breed.trim() : "";
    const weight = typeof body.weight === "string" ? body.weight.trim() : "";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    if (!tagId) {
      return res.status(400).json({ success: false, message: "tagId is required." });
    }
    const identification = parseIdentification(body);
    if (identification.error) {
      return res.status(400).json({ success: false, message: identification.error });
    }
    const { id_type: idType = null, looks = "", pen = "" } = identification.fields;

    const previousGestation = parsePreviousGestationDays(body.previousGestationDays);
    if (previousGestation.error) {
      return res.status(400).json({ success: false, message: previousGestation.error });
    }
    const initialPreviousGestationDays = previousGestation.skip ? null : previousGestation.value;

    let result;
    try {
      result = await pool.query(
        `INSERT INTO sows (
           farm_id, owner_id, tag_id, breed, weight, status, notes,
           previous_gestation_days, manual_previous_gestation_days, id_type, looks, pen
         )
         VALUES ($1, $2, $3, $4, $5, 'Open', $6, $7, $7, $8, $9, $10)
         RETURNING *`,
        [req.farmId, req.user.uid, tagId, breed, weight, notes, initialPreviousGestationDays, idType, looks, pen]
      );
    } catch (insertError) {
      if (isUniqueViolation(insertError)) {
        return res.status(409).json({
          success: false,
          message: "This Sow ID already exists. Please use a different ID."
        });
      }
      throw insertError;
    }

    res.status(201).json({ success: true, sow: serializeSow(result.rows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create sow." });
  }
};

// PATCH /api/sows/:id - edit fields and/or archive/restore. Farm-scoped.
// Every SET column name below comes from a fixed whitelist, never from user
// input; only values are parameterized.
const updateSow = async (req, res) => {
  try {
    const { rows: existingRows } = await pool.query(`SELECT * FROM sows WHERE id = $1`, [
      req.params.id,
    ]);
    const current = existingRows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }

    const body = req.body || {};
    const setClauses = ["updated_at = now()"];
    const values = [];
    let nextTagId; // tracked only to feed the assignment notification's tagId fallback below

    if (typeof body.tagId === "string") {
      const nextTag = body.tagId.trim();
      if (!nextTag) {
        return res.status(400).json({ success: false, message: "tagId cannot be empty." });
      }
      nextTagId = nextTag;
      values.push(nextTag);
      setClauses.push(`tag_id = $${values.length}`);
    }

    if (typeof body.breed === "string") {
      values.push(body.breed.trim());
      setClauses.push(`breed = $${values.length}`);
    }
    if (typeof body.weight === "string") {
      values.push(body.weight.trim());
      setClauses.push(`weight = $${values.length}`);
    }
    if (typeof body.notes === "string") {
      values.push(body.notes.trim());
      setClauses.push(`notes = $${values.length}`);
    }
    // How she's identified, and where she is (each optional).
    const identification = parseIdentification(body);
    if (identification.error) {
      return res.status(400).json({ success: false, message: identification.error });
    }
    for (const [column, value] of Object.entries(identification.fields)) {
      values.push(value);
      setClauses.push(`${column} = $${values.length}`);
    }

    const previousGestation = parsePreviousGestationDays(body.previousGestationDays);
    if (previousGestation.error) {
      return res.status(400).json({ success: false, message: previousGestation.error });
    }
    if (!previousGestation.skip) {
      // Keep the manual baseline in sync with whatever the user just entered
      // (or cleared) so it survives as the fallback after a completed
      // farrowing later overwrites the effective value.
      values.push(previousGestation.value);
      setClauses.push(`previous_gestation_days = $${values.length}`);
      values.push(previousGestation.value);
      setClauses.push(`manual_previous_gestation_days = $${values.length}`);
    }

    let nextArchived; // undefined = not touched this request
    if (typeof body.archived === "boolean") {
      nextArchived = body.archived;
      values.push(body.archived);
      setClauses.push(`archived = $${values.length}`);
      values.push(body.archived ? new Date() : null);
      setClauses.push(`archived_at = $${values.length}`);
      // Why she's leaving — asked when archiving (optional, so older apps
      // still work); cleared when she's restored.
      let reason = null;
      if (body.archived && body.archiveReason != null) {
        if (!ARCHIVE_REASONS.includes(body.archiveReason)) {
          return res.status(400).json({ success: false, message: "Choose why she is leaving: sold, culled, died or other." });
        }
        reason = body.archiveReason;
      }
      values.push(reason);
      setClauses.push(`archive_reason = $${values.length}`);
      // A note in the farmer's words — any reason (required for Other on
      // the apps).
      let note = null;
      if (reason && typeof body.archiveNote === "string" && body.archiveNote.trim()) {
        note = body.archiveNote.trim();
        if (note.length > 120) {
          return res.status(400).json({ success: false, message: "Keep it to 120 letters or fewer." });
        }
      }
      values.push(note);
      setClauses.push(`archive_note = $${values.length}`);
      // The day she died / was sold / culled / left — today when not sent
      // (older apps). Never a future day, never before she was added.
      let leftOn = null;
      if (body.archived) {
        const today = manilaToday();
        leftOn = today;
        if (body.leftOn != null) {
          if (typeof body.leftOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.leftOn)) {
            return res.status(400).json({ success: false, message: "Pick the day she left." });
          }
          if (body.leftOn > today) {
            return res.status(400).json({ success: false, message: "The day she left can't be in the future." });
          }
          const added = current.created_at ? manilaToday(new Date(current.created_at)) : null;
          if (added && body.leftOn < added) {
            return res.status(400).json({ success: false, message: "The day she left can't be before she was added to the farm." });
          }
          leftOn = body.leftOn;
        }
      }
      values.push(leftOn);
      setClauses.push(`left_on = $${values.length}`);
      // What happened (optional): one of that reason's choices.
      let why = null;
      if (reason && body.archiveWhy != null) {
        if (!(ARCHIVE_WHYS[reason] ?? []).includes(body.archiveWhy)) {
          return res.status(400).json({ success: false, message: "Choose what happened from the list." });
        }
        why = body.archiveWhy;
        // "Other": what happened, typed.
        if (why === "other" && !note) {
          return res.status(400).json({ success: false, message: "Write what happened." });
        }
      }
      values.push(why);
      setClauses.push(`archive_why = $${values.length}`);
      // She left the farm: off her caretaker's list. Restored, she comes
      // back unassigned (the Owner assigns her again if wanted).
      if (body.archived) setClauses.push("assigned_to = NULL");
    }

    let nextAssignedTo; // undefined = not touched this request
    if (body.assignedTo !== undefined) {
      if (body.assignedTo === null || body.assignedTo === "") {
        nextAssignedTo = null;
        values.push(null);
        setClauses.push(`assigned_to = $${values.length}`);
      } else {
        // Effective archived state accounts for an `archived` field arriving
        // in this same request (e.g. a client that races an unarchive with an
        // assignment) rather than only the pre-update snapshot.
        const effectiveArchived = nextArchived !== undefined ? nextArchived : Boolean(current.archived);
        if (effectiveArchived) {
          return res.status(400).json({ success: false, message: "Cannot assign an archived sow." });
        }

        const assignable = await assertAssignableCaretaker(body.assignedTo, req);
        if (!assignable) {
          return res.status(400).json({ success: false, message: "Caretaker not found or not active." });
        }

        nextAssignedTo = body.assignedTo;
        values.push(body.assignedTo);
        setClauses.push(`assigned_to = $${values.length}`);
      }
    }

    values.push(req.params.id);
    let result;
    try {
      result = await pool.query(
        `UPDATE sows SET ${setClauses.join(", ")} WHERE id = $${values.length} RETURNING *`,
        values
      );
    } catch (updateError) {
      if (isUniqueViolation(updateError)) {
        return res.status(409).json({
          success: false,
          message: "This Sow ID already exists. Please use a different ID."
        });
      }
      throw updateError;
    }
    let saved = result.rows[0];
    const previousAssignedTo = current.assigned_to ?? null;

    // Archived while pregnant / waiting for her check: that pregnancy ends.
    if (nextArchived === true && !current.archived) {
      // How she was (caretaker, pregnancy) — Restore brings it back.
      try {
        await archiveEffects.snapshotBeforeArchive(current);
      } catch (snapshotError) {
        console.error(snapshotError);
      }
      await archiveEffects.endActivePregnancies(req.params.id, req.farmId, {
        uid: req.user.uid,
        name: req.userProfile?.displayName || req.userProfile?.email || "Owner",
        role: "Owner",
      });
      // Her own plans left: not needed (kept). Her open tasks go (no
      // reminders or "overdue" for a sow who left) — not her piglets' care,
      // while they're still on the farm. Done ones stay as history. Her
      // caretaker hears once.
      try {
        await archiveEffects.setHerPlansNotNeeded(
          req.params.id,
          saved.archive_reason === "died" ? "sow-died" : "sow-archived"
        );
        await archiveEffects.removeOpenTasks(req.params.id, req.farmId);
        if (current.assigned_to) {
          await notifyCaretaker(current.assigned_to, req.farmId, "sowUnassigned", {
            sowId: req.params.id,
            tagId: current.tag_id,
            archived: true,
            archiveReason: saved.archive_reason ?? null,
          });
        }
      } catch (archiveError) {
        console.error(archiveError);
      }
    }

    // Restored: everything archiving took away comes back (pregnancy, plans,
    // tasks, caretaker) — see archiveEffects.restoreEverything.
    if (nextArchived === false && current.archived) {
      try {
        await archiveEffects.restoreEverything(req.params.id, req.farmId, {
          name: req.userProfile?.displayName || req.userProfile?.email || "Owner",
          role: "Owner",
        });
        const { rows: fresh } = await pool.query(`SELECT * FROM sows WHERE id = $1`, [req.params.id]);
        if (fresh[0]) saved = fresh[0];
      } catch (restoreError) {
        console.error(restoreError);
      }
    }

    // Her open tasks follow her: what the previous caretaker had for this sow
    // goes to the new one (or back to the Owner when she's unassigned), so
    // nothing is left with someone who can no longer do it (a caretaker can
    // only assess / check / care for their own sows). Done tasks stay as
    // history. The new caretaker hears about each, as with any assignment.
    let movedRows = [];
    if (nextAssignedTo !== undefined && previousAssignedTo && nextAssignedTo !== previousAssignedTo) {
      try {
        const moved = await pool.query(
          `UPDATE tasks SET assigned_to = $1, updated_at = now()
           WHERE farm_id = $2 AND sow_id = $3 AND assigned_to = $4 AND completed = false
           RETURNING id, title`,
          [nextAssignedTo, req.farmId, req.params.id, previousAssignedTo]
        );
        movedRows = moved?.rows ?? [];
        // Recording her farrowing was handed to the previous caretaker:
        // that ends with the sow (the Owner hands it over again if wanted).
        await pool.query(
          `UPDATE breedings SET farrowing_caretaker_id = NULL, updated_at = now()
           WHERE sow_id = $1 AND NOT completed AND farrowing_caretaker_id = $2`,
          [req.params.id, previousAssignedTo]
        );
      } catch (moveError) {
        console.error(moveError);
      }
    }

    // Notify the newly assigned Caretaker, if any. Never blocks the Owner's
    // own update response if it fails.
    if (shouldNotifyAssignment(previousAssignedTo, nextAssignedTo)) {
      try {
        await notifyCaretaker(nextAssignedTo, req.farmId, "sowAssigned", {
          sowId: req.params.id,
          tagId: nextTagId ?? current.tag_id,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    // Separately, tell the PREVIOUS Caretaker when the sow is taken away from
    // them — reassigned to someone else, or unassigned outright. Fires only
    // when `assignedTo` was actually part of this request AND really changed
    // away from a real previous assignee.
    if (nextAssignedTo !== undefined && previousAssignedTo && nextAssignedTo !== previousAssignedTo) {
      try {
        await notifyCaretaker(previousAssignedTo, req.farmId, "sowUnassigned", {
          sowId: req.params.id,
          tagId: nextTagId ?? current.tag_id,
          // "…Her 2 open tasks moved too."
          movedTasks: movedRows.length,
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    // The new caretaker hears about each task that came with her.
    if (nextAssignedTo) {
      for (const task of movedRows) {
        try {
          await notifyCaretaker(nextAssignedTo, req.farmId, "taskAssigned", {
            sowId: req.params.id,
            taskId: task.id,
            taskTitle: task.title,
            taskCategory: task.category,
            taskAction: task.action ?? null,
          });
        } catch (notifyError) {
          console.error(notifyError);
        }
      }
    }

    res.json({ success: true, sow: serializeSow(saved), movedTasks: movedRows.length });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update sow." });
  }
};

// GET /api/sows/:id/delete-impact — what deleting her with all her records
// would erase (counts), shown in the warning before the Owner types the code.
const getSowDeleteImpact = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT farm_id, owner_id FROM sows WHERE id = $1`, [req.params.id]);
    if (!rows[0] || !inFarm(rows[0], req)) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }
    const { rows: counts } = await pool.query(
      `SELECT
         (SELECT count(*) FROM breedings WHERE sow_id = $1)::int AS breedings,
         (SELECT count(*) FROM breedings WHERE sow_id = $1 AND completed AND farrowing_date IS NOT NULL)::int AS farrowings,
         (SELECT count(*) FROM health_assessments WHERE sow_id = $1)::int AS health_checks,
         (SELECT count(*) FROM vaccination_records WHERE sow_id = $1)::int AS care_records,
         (SELECT count(*) FROM pregnancy_checks WHERE sow_id = $1)::int AS heat_checks,
         (SELECT count(*) FROM tasks WHERE sow_id = $1 AND NOT completed)::int AS open_tasks`,
      [req.params.id]
    );
    const c = counts[0] || {};
    res.json({
      success: true,
      impact: {
        breedings: c.breedings ?? 0,
        farrowings: c.farrowings ?? 0,
        healthChecks: c.health_checks ?? 0,
        careRecords: c.care_records ?? 0,
        heatChecks: c.heat_checks ?? 0,
        openTasks: c.open_tasks ?? 0,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load sow records." });
  }
};

// DELETE /api/sows/:id - hard delete. Farm-scoped.
//
// Unlike the Firestore version this replaces (which deleted unconditionally,
// silently leaving any referencing breeding/task/health-assessment documents
// behind), this never silently deletes historical breeding or
// health-assessment records. A sow with any referencing breeding or health
// assessment is rejected with 409. A referencing PostgreSQL task row (if any
// — from the one-time bulk migration) is auto-nulled by the schema's
// ON DELETE SET NULL, matching this project's existing stance that tasks are
// not "historical records" the same way breedings/assessments are.
//
// PostgreSQL is the sole, authoritative check: breedingController.js and
// healthAssessmentController.js are both fully migrated now, so their tables
// are live, not a frozen bulk-migration snapshot. An earlier Firestore
// fallback here (for when those two controllers were not yet migrated) has
// been removed — it was not just redundant but a latent correctness risk: a
// breeding/assessment properly deleted via the PostgreSQL-based controllers
// is never removed from Firestore, so that fallback could have reported
// stale history for a sow PostgreSQL correctly says has none.
const deleteSow = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT farm_id, owner_id FROM sows WHERE id = $1`, [
      req.params.id,
    ]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }

    // "Delete her and all her records" — the Owner saw the counts and typed
    // the code (?withRecords=true). Everything of hers goes, in one step.
    if (req.query?.withRecords === "true") {
      try {
        await withTransaction(async (client) => {
          const id = req.params.id;
          await client.query(`DELETE FROM tasks WHERE sow_id = $1`, [id]);
          await client.query(`DELETE FROM health_assessment_activities WHERE sow_id = $1`, [id]);
          await client.query(`DELETE FROM health_assessments WHERE sow_id = $1`, [id]);
          // Care plans (their tasks follow: ON DELETE CASCADE).
          await client.query(`DELETE FROM vaccination_records WHERE sow_id = $1`, [id]);
          await client.query(`DELETE FROM pregnancy_checks WHERE sow_id = $1`, [id]);
          await client.query(`DELETE FROM breedings WHERE sow_id = $1`, [id]);
          await client.query(`DELETE FROM sows WHERE id = $1`, [id]);
        });
      } catch (txError) {
        if (isForeignKeyViolation(txError)) {
          return res.status(409).json({
            success: false,
            message: "Some of her records could not be removed, so nothing was deleted. Please try again.",
          });
        }
        throw txError;
      }
      return res.json({ success: true, message: "Sow and her records deleted." });
    }

    const [{ rows: pgBreedingRows }, { rows: pgAssessmentRows }] = await Promise.all([
      pool.query(`SELECT 1 FROM breedings WHERE sow_id = $1 LIMIT 1`, [req.params.id]),
      pool.query(`SELECT 1 FROM health_assessments WHERE sow_id = $1 LIMIT 1`, [req.params.id]),
    ]);
    const hasHistory = pgBreedingRows.length > 0 || pgAssessmentRows.length > 0;

    if (hasHistory) {
      return res.status(409).json({
        success: false,
        message:
          "This sow has breeding or health records, so she cannot be deleted. Keep her archived — your farm history stays correct.",
      });
    }

    // Care already given (e.g. a gilt's deworming marked done) is kept.
    const { rows: doneCareRows } = await pool.query(
      `SELECT 1 FROM vaccination_records WHERE sow_id = $1 AND completed LIMIT 1`,
      [req.params.id]
    );
    if (doneCareRows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "This sow has care marked as done and cannot be deleted. Archive her instead.",
      });
    }

    try {
      // Her plans not done yet go with her (their tasks follow).
      await pool.query(`DELETE FROM vaccination_records WHERE sow_id = $1 AND NOT completed`, [req.params.id]);
      await pool.query(`DELETE FROM sows WHERE id = $1`, [req.params.id]);
    } catch (deleteError) {
      if (isForeignKeyViolation(deleteError)) {
        return res.status(409).json({
          success: false,
          message: "This sow still has records linked to her and cannot be deleted. Archive her instead.",
        });
      }
      throw deleteError;
    }

    res.json({ success: true, message: "Sow deleted successfully." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete sow." });
  }
};

module.exports = {
  archiveEffects,
  getSows,
  getSowById,
  createSow,
  updateSow,
  deleteSow,
  getSowDeleteImpact,
  getMySows,
  getFarmVisibleSows,
  getFarmVisibleSowById,
  // exported for unit tests (pure functions — no database call)
  isAssignableCaretaker,
  filterMySows,
  serializeFarmVisibleSow,
  buildCaretakerNotification,
  shouldNotifyAssignment
};
