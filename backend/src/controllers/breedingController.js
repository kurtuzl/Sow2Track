const { pool } = require("../config/postgres");
const {
  syncVaccinationDatesToFarrowing,
  completeFarrowingDayPlan,
  recordFarrowingDayGiven,
  autoPlanPenTransfer,
  autoPlanPenCleaning,
  shiftBeforeFarrowingDates,
  daysBetween,
  removePigletPlansIfNoLitter,
  autoPlanWeaning,
  autoPlanWeaningPending,
  nursingBreedError,
  WEANING,
  SOW_COLS: VAX_SOW_COLS,
} = require("../utils/vaccinationRules");
const AFTER_KEYS = VAX_SOW_COLS.filter((c) => c.offset > 0).map((c) => c.key);
const { LOST_REASONS, LOST_NOTE_MAX, ARCHIVED_REASON, endPregnancy } = require("../utils/pregnancyLoss");
const { correctionNote } = require("../utils/setAside");
const {
  PIGLET_REASONS,
  markNotNeeded,
  restoreNotNeeded,
  pigletReasonForLitterEnd,
} = require("../utils/careNotNeeded");
const {
  DEFAULT_GESTATION_DAYS,
  MIN_GESTATION_DAYS,
  MAX_GESTATION_DAYS,
  computeEFD,
  withLastAttempt,
  manilaToday,
  validateEventDate,
  withCurrentAttemptDate,
  previousAttemptDate,
  farrowingDayError,
  litterSizeError,
  confirmTooEarlyError,
  readableDate,
} = require("../utils/gestation");
const { findMyActiveCaretaker, canRecordFarrowing, isAssignedSow } = require("../utils/caretakerAccess");
const { cleanPen, moveBack, undoMoveBack, serializePenMoves, PEN_MOVE_COLUMNS } = require("../utils/penMoves");

const isUniqueViolation = (error) => error && error.code === "23505";
const isForeignKeyViolation = (error) => error && error.code === "23503";

const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

// Columns selected on every read — date columns are cast to text so they
// always come back as plain "YYYY-MM-DD" strings (matching the Firestore
// shape this replaces), independent of node-postgres's DATE type parsing.
const SELECT_COLUMNS = `id, sow_id, sow_number, breed,
  breeding_date::text AS breeding_date, gestation_days,
  expected_farrowing_date::text AS expected_farrowing_date, boar_id, notes,
  pregnancy_status, breeding_attempts, completed,
  farrowing_date::text AS farrowing_date, total_born, born_alive, stillborn,
  mummified, farrowing_notes, farrowed_by_role, farrowed_by_user_id,
  farrowed_by_name, pregnancy_decided_by_uid, pregnancy_decided_by_name,
  pregnancy_decided_by_role, pregnancy_decided_at, farrowing_caretaker_id,
  weaned_on::text AS weaned_on, litter_end_reason, weaned_count, litter_taken_to,
  litter_taken_sow_id, litter_taken_sow_tag, litter_end_why, litter_end_note, undo_snapshot, corrections,
  ${PEN_MOVE_COLUMNS},
  farm_id, owner_id, created_at, updated_at`;

// ── Mistakes you can take back ──
// Every save that changes where she is (confirm, not pregnant, pregnancy
// lost, farrowing, weaning) remembers what it did in undo_snapshot
// { kind, by, at, … } — so Undo / Remove (mistake) takes exactly that back.
// A caretaker can take back only their own, within 5 minutes; the Owner any
// time (her latest record — a newer one locks it).
const UNDO_WINDOW_MS = 5 * 60 * 1000;
const actorOf = (req, role) => ({
  uid: req.user.uid,
  name: req.userProfile?.displayName || req.userProfile?.email || role,
  role,
});
const snapshotOf = (kind, uid, extra = {}) => JSON.stringify({ kind, by: uid, at: new Date().toISOString(), ...extra });
/** The caretaker's own save of `kind`, still within 5 minutes. */
const ownFreshChange = (row, kind, uid) => {
  const snap = row?.undo_snapshot;
  return Boolean(snap && snap.kind === kind && snap.by === uid && Date.now() - Date.parse(snap.at) <= UNDO_WINDOW_MS);
};
const TOO_LATE = {
  success: false,
  reason: "undoTooLate",
  message: "Undo works for 5 minutes after you save. Ask the farm owner to fix it.",
};

// Runs `fn(client)` inside BEGIN/COMMIT, rolling back and rethrowing on any
// failure. Used by every handler that changes more than one PostgreSQL row
// across tables (a breeding plus a sow), per this migration's requirement
// that such operations be transactional.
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
// mechanism; the owner_id check is defense-in-depth.
const inFarm = (row, req) =>
  row && row.farm_id === req.farmId && row.owner_id === req.user.uid;

// Confirm a boarId points at a registered, non-archived boar in the active
// farm. `exec` is either the shared pool (read-only validation outside a
// transaction) or a checked-out transaction client. boars now live in
// PostgreSQL (boarController.js) — this reads that same table, not Firestore.
const checkBoar = async (exec, boarId, req) => {
  const { rows } = await exec.query(
    `SELECT farm_id, owner_id, archived FROM boars WHERE id = $1`,
    [boarId]
  );
  const row = rows[0];
  if (!row || row.farm_id !== req.farmId || row.owner_id !== req.user.uid) {
    return { status: 404, message: "Selected boar not found." };
  }
  if (row.archived) {
    return {
      status: 409,
      message: "That boar is archived. Restore it or choose another boar.",
    };
  }
  return null;
};

// Confirm a sowId points at a sow in the active farm. sows now live in
// PostgreSQL (sowController.js) — this reads that same table, not Firestore.
const checkSow = async (exec, sowId, req) => {
  const { rows } = await exec.query(`SELECT farm_id, owner_id FROM sows WHERE id = $1`, [
    sowId,
  ]);
  const row = rows[0];
  return Boolean(row) && row.farm_id === req.farmId && row.owner_id === req.user.uid;
};

// Best-effort sync of the denormalised sow.status, scoped to `farmId` — an
// UPDATE with a WHERE clause that matches nothing is a safe no-op, the same
// guarantee the original read-then-write version gave. `exec` is always a
// transaction client here (every caller changes both a breeding and a sow).
const setSowStatus = async (exec, sowId, farmId, status) => {
  if (!sowId) return;
  await exec.query(`UPDATE sows SET status = $1, updated_at = now() WHERE id = $2 AND farm_id = $3`, [
    status,
    sowId,
    farmId,
  ]);
};

// Whole days between two YYYY-MM-DD dates, parsed as UTC so the result is
// unaffected by DST/timezone.
const actualGestationDays = (breedingDate, farrowingDate) => {
  const start = new Date(`${breedingDate}T00:00:00Z`);
  const end = new Date(`${farrowingDate}T00:00:00Z`);
  return Math.round((end.getTime() - start.getTime()) / 86400000);
};

// Recompute the effective sow.previousGestationDays from her completed
// farrowing history — same chronology rule as before (newest by createdAt,
// breedingDate as tiebreaker; farrowingDate is never the tiebreaker, since
// two cycles can share one). `exec` is always a transaction client here.
const syncPreviousGestationDays = async (exec, sowId, farmId) => {
  if (!sowId) return;
  const { rows: sowRows } = await exec.query(
    `SELECT manual_previous_gestation_days FROM sows WHERE id = $1 AND farm_id = $2`,
    [sowId, farmId]
  );
  if (sowRows.length === 0) return;
  const manual = sowRows[0].manual_previous_gestation_days ?? null;

  const { rows: breedingRows } = await exec.query(
    `SELECT breeding_date::text AS breeding_date, farrowing_date::text AS farrowing_date, created_at
     FROM breedings
     WHERE sow_id = $1 AND farm_id = $2 AND completed = true AND farrowing_date IS NOT NULL`,
    [sowId, farmId]
  );

  const createdIso = (b) => toISO(b.created_at) || "";
  const sorted = [...breedingRows].sort((a, b) => {
    const byCreated = createdIso(b).localeCompare(createdIso(a));
    if (byCreated !== 0) return byCreated;
    return String(b.breeding_date).localeCompare(String(a.breeding_date));
  });

  let value = manual;
  for (const breeding of sorted) {
    const days = actualGestationDays(breeding.breeding_date, breeding.farrowing_date);
    if (Number.isInteger(days) && days >= MIN_GESTATION_DAYS && days <= MAX_GESTATION_DAYS) {
      value = days;
      break;
    }
  }

  await exec.query(`UPDATE sows SET previous_gestation_days = $1, updated_at = now() WHERE id = $2`, [
    value,
    sowId,
  ]);
};

// Pure: breedings already scoped to one farm, filtered to only those for a
// sow in `mySowIds`. No longer used internally by getMyBreedings (the SQL
// query below filters directly), but kept exported — myHomeEndpoints.test.js
// (shared across sow/breeding/health-assessment controllers) still tests it.
const filterMyBreedings = (breedings, mySowIds) =>
  breedings.filter((b) => mySowIds.has(b.sowId));

// Pure: true when `caretaker` may record a farrowing for `breedingRow` whose
// sow is `sowRow` — same farm as the breeding, AND the shared
// caretakerAccess.canRecordFarrowing rule (the sow is assigned to this
// caretaker AND the Owner handed this pregnancy's farrowing to them).
// Exported for unit tests.
const isFarrowableByCaretaker = (breedingRow, sowRow, caretaker) =>
  Boolean(breedingRow) &&
  Boolean(caretaker) &&
  breedingRow.farm_id === caretaker.farm_id &&
  canRecordFarrowing(sowRow, caretaker, breedingRow);

// Resolves the caller's active caretaker relationship and verifies a single
// breeding both belongs to their farm and is one they're allowed to farrow.
// Returns one of:
//   { status: "not_found" } — no active caretaker, wrong farm, breeding
//     doesn't exist, or the sow isn't currently assigned to this caretaker.
//     Deliberately the SAME response for all of these — never reveals
//     whether a breeding/sow exists outside the caller's own access.
//   { status: "ok", caretaker, breedingRow } — allowed.
const resolveMyFarrowableBreeding = async (req, breedingId) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return { status: "not_found" };

  const { rows: breedingRows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [
    breedingId,
  ]);
  const breedingRow = breedingRows[0];
  if (!breedingRow || breedingRow.farm_id !== caretaker.farm_id) return { status: "not_found" };

  const { rows: sowRows } = await pool.query(`SELECT farm_id, archived FROM sows WHERE id = $1`, [
    breedingRow.sow_id,
  ]);
  const sowRow = sowRows[0] || null;

  if (!canRecordFarrowing(sowRow, caretaker, breedingRow)) return { status: "not_found" };

  return { status: "ok", caretaker, breedingRow };
};

// Shape returned to clients — matches the Breeding type used by the
// Sow2Track Web UI (web/src/lib/types.ts).
const serializeBreeding = (row) => ({
  // Her pen moves in this cycle (to the farrowing pen and back).
  ...serializePenMoves(row),
  id: row.id,
  sowId: row.sow_id,
  sowNumber: row.sow_number,
  breed: row.breed ?? "",
  breedingDate: row.breeding_date,
  gestationDays: row.gestation_days,
  expectedFarrowingDate: row.expected_farrowing_date,
  boarId: row.boar_id ?? "",
  notes: row.notes ?? "",
  pregnancyStatus: row.pregnancy_status,
  breedingAttempts: Array.isArray(row.breeding_attempts) ? row.breeding_attempts : [],
  // Her latest save that can be taken back: { kind, by, at } (no ids).
  lastChange: row.undo_snapshot
    ? { kind: row.undo_snapshot.kind, by: row.undo_snapshot.by ?? null, at: row.undo_snapshot.at ?? null }
    : null,
  // "Removed / Restored by …" notes for her history.
  corrections: Array.isArray(row.corrections) ? row.corrections : [],
  completed: Boolean(row.completed),
  farrowingDate: row.farrowing_date ?? null,
  totalBorn: row.total_born ?? null,
  bornAlive: row.born_alive ?? null,
  stillborn: row.stillborn ?? null,
  mummified: row.mummified ?? null,
  farrowingNotes: row.farrowing_notes ?? "",
  // Who records this pregnancy's farrowing: null = the Owner, else the
  // caretaker it was handed over to.
  farrowingCaretakerId: row.farrowing_caretaker_id ?? null,
  // The day her litter was weaned (null = not yet).
  weanedOn: row.weaned_on ?? null,
  // Why her litter ended that day: 'weaned', 'died', 'gone' (all left her
  // early) or 'fostered' (older records, and archiving a nursing sow).
  litterEndReason: row.litter_end_reason ?? null,
  // How many piglets were weaned (null = not said).
  weanedCount: row.weaned_count ?? null,
  // Taken from her: where the piglets went, the other sow, and why.
  litterTakenTo: row.litter_taken_to ?? null,
  litterTakenSowId: row.litter_taken_sow_id ?? null,
  litterTakenSowTag: row.litter_taken_sow_tag ?? null,
  litterEndWhy: row.litter_end_why ?? null,
  // What the farmer typed: All died → "Other" reason; Gone early → what happened.
  litterEndNote: row.litter_end_note ?? null,
  farrowedBy: row.farrowed_by_role
    ? { role: row.farrowed_by_role, userId: row.farrowed_by_user_id, name: row.farrowed_by_name }
    : null,
  // Who confirmed the pregnancy / marked the breeding unsuccessful.
  decidedBy: row.pregnancy_decided_by_role
    ? {
        role: row.pregnancy_decided_by_role,
        userId: row.pregnancy_decided_by_uid ?? null,
        name: row.pregnancy_decided_by_name ?? "",
        at: toISO(row.pregnancy_decided_at),
      }
    : null,
  // Computed at read time, never stored — same rule as before.
  actualGestationDays:
    row.completed && row.farrowing_date
      ? actualGestationDays(row.breeding_date, row.farrowing_date)
      : null,
  farmId: row.farm_id ?? null,
  ownerId: row.owner_id,
  createdAt: toISO(row.created_at),
});

// Validate the litter payload shared by POST /:id/farrow and the farrowing-record
// edit path in PATCH /:id. Returns { error } or { value }.
const parseFarrowingResult = (body) => {
  if (!body.farrowingDate) {
    return { error: "farrowingDate must be in YYYY-MM-DD format." };
  }
  const dateError = validateEventDate(body.farrowingDate, "farrowingDate");
  if (dateError) {
    return { error: dateError };
  }
  const value = { farrowingDate: body.farrowingDate };
  for (const key of ["totalBorn", "bornAlive", "stillborn", "mummified"]) {
    const n = Number(body[key]);
    if (!Number.isInteger(n) || n < 0) {
      return { error: `${key} must be a whole number of 0 or more.` };
    }
    value[key] = n;
  }
  const sum = value.bornAlive + value.stillborn + value.mummified;
  if (sum !== value.totalBorn) {
    return {
      error: `Total Born (${value.totalBorn}) must equal Born Alive + Stillborn + Mummified (${sum}).`,
    };
  }
  const litterError = litterSizeError(value.totalBorn);
  if (litterError) return { error: litterError };
  const rawNotes =
    typeof body.farrowingNotes === "string"
      ? body.farrowingNotes
      : typeof body.notes === "string"
        ? body.notes
        : "";
  value.farrowingNotes = rawNotes.trim();
  return { value };
};

// Pure: builds the structured farrowedBy actor persisted on a farrowing
// record. `role` is fixed by which authenticated route called this (never
// client input); `uid` is req.user.uid; `profile` is req.userProfile.
const buildFarrowedBy = (role, uid, profile) => ({
  role,
  userId: uid,
  name: profile?.displayName || profile?.email || role,
});

// ── Owner-notify-on-Caretaker-action ─────────────────────────────────────
// One-shot action-event notification for the Owner, written at the moment
// the caretaker's own farrowing record commits. notificationController.js is
// now PostgreSQL-only for notification storage, so this writes to the same
// notifications table it reads. No event_key: a one-shot action-event, not a
// lazily-regenerated reminder — a repeated action is a new event.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a recorded farrowing. Exported for tests. */
const buildOwnerNotification = (type, fields) => {
  if (type === "litterEndRecorded") {
    return {
      type,
      sowId: fields.sowId ?? null,
      breedingId: fields.breedingId ?? null,
      taskId: null,
      healthAssessmentId: null,
      data: {
        caretakerName: fields.caretakerName || "",
        sowNumber: fields.sowNumber || "",
        reason: fields.reason || "weaned",
        // "Sow died" picked: the Owner is asked to archive her.
        sowDied: Boolean(fields.sowDied),
      },
    };
  }
  if (type !== "farrowingRecorded") return null;
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: fields.breedingId ?? null,
    taskId: null,
    healthAssessmentId: null,
    data: {
      caretakerName: fields.caretakerName || "",
      sowNumber: fields.sowNumber || "",
      bornAlive: fields.bornAlive ?? 0,
      totalBorn: fields.totalBorn ?? 0,
    },
  };
};

// ── Owner-notify-on-breeding-lifecycle-event ─────────────────────────────
// One-shot action-event notifications for the Caretaker assigned to the
// sow, written at the moment the OWNER's own breeding-lifecycle action
// commits — same convention as buildOwnerNotification above (opposite
// direction: Caretaker acts, Owner is notified).
//
// breedingId is omitted (null) ONLY for breedingRemovedByOwner — by the time
// that notification is created the breeding row has already been DELETEd,
// and breeding_id's FK requires the referenced row to exist AT INSERT TIME
// regardless of its ON DELETE SET NULL behavior (that clause only governs
// EXISTING references once the row is later deleted, not a fresh insert
// pointing at an already-gone id) — same reasoning as taskDeletedByOwner's
// taskId in taskController.js. Every other type here keeps breedingId: the
// breeding row still exists when they're created.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a breeding-lifecycle event the Owner
 *  triggered. Exported for tests. */
const buildCaretakerNotification = (type, fields) => {
  if (
    type !== "farrowingRecordedByOwner" &&
    type !== "breedingRecordedByOwner" &&
    type !== "pregnancyConfirmedByOwner" &&
    type !== "gestationReopenedByOwner" &&
    type !== "breedingRemovedByOwner" &&
    type !== "breedingUpdatedByOwner" &&
    type !== "breedingUnsuccessfulByOwner" &&
    type !== "rebreedingRecordedByOwner" &&
    // Farrowing hand-over (gestation card).
    type !== "farrowingHandedOver" &&
    type !== "farrowingTakenBack"
  ) {
    return null;
  }
  if (type === "farrowingRecordedByOwner") {
    return {
      type,
      sowId: fields.sowId ?? null,
      breedingId: fields.breedingId ?? null,
      taskId: null,
      healthAssessmentId: null,
      data: {
        sowNumber: fields.sowNumber || "",
        bornAlive: fields.bornAlive ?? 0,
        totalBorn: fields.totalBorn ?? 0,
      },
    };
  }
  if (type === "breedingRecordedByOwner") {
    return {
      type,
      sowId: fields.sowId ?? null,
      breedingId: fields.breedingId ?? null,
      taskId: null,
      healthAssessmentId: null,
      data: {
        sowNumber: fields.sowNumber || "",
        expectedFarrowingDate: fields.expectedFarrowingDate || "",
      },
    };
  }
  if (type === "breedingRemovedByOwner") {
    return {
      type,
      sowId: fields.sowId ?? null,
      breedingId: null,
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: fields.sowNumber || "" },
    };
  }
  if (type === "breedingUpdatedByOwner" || type === "rebreedingRecordedByOwner") {
    return {
      type,
      sowId: fields.sowId ?? null,
      breedingId: fields.breedingId ?? null,
      taskId: null,
      healthAssessmentId: null,
      data: {
        sowNumber: fields.sowNumber || "",
        expectedFarrowingDate: fields.expectedFarrowingDate || "",
      },
    };
  }
  // pregnancyConfirmedByOwner / gestationReopenedByOwner / breedingUnsuccessfulByOwner — same minimal shape.
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: fields.breedingId ?? null,
    taskId: null,
    healthAssessmentId: null,
    data: { sowNumber: fields.sowNumber || "" },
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

// GET /api/breedings
const listBreedings = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${SELECT_COLUMNS} FROM breedings WHERE farm_id = $1 ORDER BY created_at DESC`,
      [req.farmId]
    );
    res.json({ success: true, breedings: rows.map(serializeBreeding) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load breedings." });
  }
};

// GET /api/breedings/mine — Caretaker-only.
const getMyBreedings = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    const { rows } = await pool.query(
      // With the name of the caretaker who farrows her, so a caretaker sees
      // "Ben" (not "the farm owner") on another caretaker's sow.
      `SELECT ${SELECT_COLUMNS},
              (SELECT COALESCE(u.display_name, c.email)
                 FROM caretakers c LEFT JOIN users u ON u.uid = c.caretaker_uid
                WHERE c.id = breedings.farrowing_caretaker_id) AS farrowing_caretaker_name
       FROM breedings
       WHERE farm_id = $1
         AND sow_id IN (SELECT id FROM sows WHERE farm_id = $1 AND NOT archived)
       ORDER BY created_at DESC`,
      [caretaker.farm_id]
    );

    res.json({
      success: true,
      breedings: rows.map((row) => ({
        ...serializeBreeding(row),
        farrowingCaretakerName: row.farrowing_caretaker_name ?? null
      }))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to load your assigned breedings.",
    });
  }
};

// POST /api/breedings — create. Duplicate-active-breeding detection is
// enforced by the database's uq_one_active_breeding_per_sow unique index
// (partial, WHERE NOT completed); the pre-check below exists only to give a
// precise, sow-number-naming message — the actual guarantee is the index.
// The sow's latest farrowing date ("YYYY-MM-DD"), or null — other than
// `exceptId`'s own.
const latestFarrowingOf = async (sowId, farmId, exceptId = null) => {
  const { rows } = await pool.query(
    `SELECT max(farrowing_date)::text AS last FROM breedings
     WHERE sow_id = $1 AND farm_id = $2 AND farrowing_date IS NOT NULL AND ($3::text IS NULL OR id <> $3)`,
    [sowId, farmId, exceptId]
  );
  return rows?.[0]?.last ?? null;
};

/** Her latest farrowing (the litter she may still be nursing), or null. */
const latestLitterOf = async (sowId, farmId, exceptId = null) => {
  const { rows } = await pool.query(
    `SELECT id, farrowing_date::text AS farrowing_date, born_alive, weaned_on::text AS weaned_on
     FROM breedings
     WHERE sow_id = $1 AND farm_id = $2 AND farrowing_date IS NOT NULL AND ($3::text IS NULL OR id <> $3)
     ORDER BY farrowing_date DESC LIMIT 1`,
    [sowId, farmId, exceptId]
  );
  return rows?.[0] ?? null;
};

const createBreeding = async (req, res) => {
  try {
    const body = req.body || {};
    const { sowId, sowNumber, breedingDate, boarId } = body;

    if (!sowId || !sowNumber || !breedingDate || !boarId) {
      return res.status(400).json({
        success: false,
        message: "sowId, sowNumber, breedingDate, and boarId are required.",
      });
    }
    const breedingDateError = validateEventDate(breedingDate, "breedingDate");
    if (breedingDateError) {
      return res.status(400).json({ success: false, message: breedingDateError });
    }

    if (!(await checkSow(pool, sowId, req))) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }

    const gestationDays =
      body.gestationDays === undefined ? DEFAULT_GESTATION_DAYS : Number(body.gestationDays);
    if (
      !Number.isInteger(gestationDays) ||
      gestationDays < MIN_GESTATION_DAYS ||
      gestationDays > MAX_GESTATION_DAYS
    ) {
      return res.status(400).json({
        success: false,
        message: `gestationDays must be an integer between ${MIN_GESTATION_DAYS} and ${MAX_GESTATION_DAYS}.`,
      });
    }

    // Two cycles can't overlap: bred after her last farrowing.
    const lastFarrowing = await latestFarrowingOf(sowId, req.farmId);
    if (lastFarrowing && breedingDate <= lastFarrowing) {
      return res.status(400).json({
        success: false,
        message: `The breeding date must be after her last farrowing (${readableDate(lastFarrowing)}).`,
      });
    }
    // One cycle at a time: bred only after her litter is weaned.
    const nursing = nursingBreedError(await latestLitterOf(sowId, req.farmId), breedingDate);
    if (nursing) {
      return res.status(409).json({ success: false, reason: nursing.reason, message: nursing.message });
    }

    const { rows: activeRows } = await pool.query(
      `SELECT 1 FROM breedings WHERE sow_id = $1 AND farm_id = $2 AND NOT completed LIMIT 1`,
      [sowId, req.farmId]
    );
    if (activeRows.length > 0) {
      return res.status(409).json({
        success: false,
        message: `${sowNumber} already has an active breeding. Complete the current gestation before adding a new one.`,
      });
    }

    const cleanBoar = String(boarId).trim();
    const boarError = await checkBoar(pool, cleanBoar, req);
    if (boarError) {
      return res.status(boarError.status).json({ success: false, message: boarError.message });
    }

    const breedingAttempts = [{ date: breedingDate, boarId: cleanBoar, result: "pending" }];

    let result;
    try {
      result = await pool.query(
        `INSERT INTO breedings (
           sow_id, sow_number, breed, breeding_date, gestation_days, expected_farrowing_date,
           boar_id, notes, pregnancy_status, breeding_attempts, completed, farm_id, owner_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9, false, $10, $11)
         RETURNING ${SELECT_COLUMNS}`,
        [
          sowId,
          sowNumber,
          typeof body.breed === "string" ? body.breed.trim() : "",
          breedingDate,
          gestationDays,
          computeEFD(breedingDate, gestationDays),
          cleanBoar,
          typeof body.notes === "string" ? body.notes.trim() : "",
          JSON.stringify(breedingAttempts),
          req.farmId,
          req.user.uid,
        ]
      );
    } catch (insertError) {
      if (isUniqueViolation(insertError)) {
        return res.status(409).json({
          success: false,
          message: `${sowNumber} already has an active breeding. Complete the current gestation before adding a new one.`,
        });
      }
      throw insertError;
    }

    const saved = result.rows[0];

    // Notify the sow's assigned Caretaker, if any. Never blocks the Owner's
    // own response if it fails, and never fires when there is no assigned
    // Caretaker to notify.
    try {
      // A new breeding has no farrower yet — nobody to tell.
      const assignedTo = saved.farrowing_caretaker_id ?? null;
      if (assignedTo) {
        await notifyCaretaker(assignedTo, req.farmId, "breedingRecordedByOwner", {
          sowId,
          breedingId: saved.id,
          sowNumber,
          expectedFarrowingDate: saved.expected_farrowing_date,
        });
      }
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.status(201).json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create breeding." });
  }
};

// PATCH /api/breedings/:id — general field edit, or a farrowing-record edit
// (from the "Edit Farrowing Record" modal) when farrowingDate is present.
// The farrowing-edit path also resyncs the sow's previousGestationDays, so
// the whole handler runs inside one transaction.
const updateBreeding = async (req, res) => {
  try {
    const body = req.body || {};
    const isFarrowingEdit = body.farrowingDate !== undefined;

    if (body.breedingDate !== undefined) {
      const breedingDateError = validateEventDate(body.breedingDate, "breedingDate");
      if (breedingDateError) {
        return res.status(400).json({ success: false, message: breedingDateError });
      }
    }
    let days;
    if (body.gestationDays !== undefined) {
      days = Number(body.gestationDays);
      if (!Number.isInteger(days) || days < MIN_GESTATION_DAYS || days > MAX_GESTATION_DAYS) {
        return res.status(400).json({
          success: false,
          message: `gestationDays must be an integer between ${MIN_GESTATION_DAYS} and ${MAX_GESTATION_DAYS}.`,
        });
      }
    }
    let farrowingValue;
    if (isFarrowingEdit) {
      const { error, value } = parseFarrowingResult(body);
      if (error) {
        return res.status(400).json({ success: false, message: error });
      }
      farrowingValue = value;
    }

    const { rows: existingRows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [
      req.params.id,
    ]);
    const current = existingRows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }

    // Date ranges against the stored record: a new breeding date stays on or
    // after the previous (failed) attempt and on or before any farrowing
    // date; a farrowing date never precedes the breeding date.
    const breedingDateChanged =
      body.breedingDate !== undefined && body.breedingDate !== current.breeding_date;
    const nextBreedingDate = body.breedingDate ?? current.breeding_date;
    if (breedingDateChanged) {
      const prior = previousAttemptDate(current.breeding_attempts);
      if (prior && body.breedingDate < prior) {
        return res.status(400).json({
          success: false,
          message: `The breeding date can't be before the previous breeding attempt (${readableDate(prior)}).`,
        });
      }
      // Her recorded checks happened after the breeding — the date can't move
      // past the first one (its Day would be wrong, even negative).
      const { rows: firstRows } = await pool.query(
        `SELECT
           (SELECT MIN(check_date)::text FROM pregnancy_checks WHERE breeding_id = $1 AND attempt_date = $2) AS heat,
           (SELECT MIN(assessment_date)::text FROM health_assessments WHERE breeding_id = $1) AS health`,
        [req.params.id, current.breeding_date]
      );
      const first = firstRows[0] || {};
      if (first.heat && body.breedingDate > first.heat) {
        return res.status(400).json({
          success: false,
          reason: "AFTER_HEAT_CHECK",
          message: `The breeding date can't be after her first recorded heat check (${readableDate(first.heat)}). Delete that check first if it was wrong.`,
        });
      }
      if (first.health && body.breedingDate > first.health) {
        return res.status(400).json({
          success: false,
          reason: "AFTER_HEALTH_CHECK",
          message: `The breeding date can't be after her first health check on this pregnancy (${readableDate(first.health)}).`,
        });
      }
    }
    const nextFarrowingDate = isFarrowingEdit ? farrowingValue.farrowingDate : current.farrowing_date;
    if (nextFarrowingDate && nextFarrowingDate < nextBreedingDate) {
      return res.status(400).json({
        success: false,
        message: `The farrowing date (${readableDate(nextFarrowingDate)}) can't be before the breeding date (${readableDate(nextBreedingDate)}).`,
      });
    }
    // Only when a date actually changes — an untouched old record is never
    // blocked by this (e.g. a notes-only edit).
    const farrowingDateChanged = isFarrowingEdit && farrowingValue.farrowingDate !== current.farrowing_date;
    if (nextFarrowingDate && (breedingDateChanged || farrowingDateChanged)) {
      const dayError = farrowingDayError(nextBreedingDate, nextFarrowingDate);
      if (dayError) return res.status(400).json({ success: false, message: dayError });
    }
    // A corrected farrowing date can't reach into her next cycle: it must
    // be before her next breeding.
    if (farrowingDateChanged) {
      const { rows: nextRows } = await pool.query(
        `SELECT MIN(breeding_date)::text AS next FROM breedings
         WHERE sow_id = $1 AND id <> $2 AND breeding_date > $3`,
        [current.sow_id, req.params.id, nextBreedingDate]
      );
      const next = nextRows[0]?.next ?? null;
      if (next && farrowingValue.farrowingDate >= next) {
        return res.status(400).json({
          success: false,
          message: `The farrowing date must be before her next breeding (${readableDate(next)}).`,
        });
      }
    }
    // An active breeding can't be dated on or before her last farrowing.
    if (breedingDateChanged && !current.completed) {
      const lastFarrowing = await latestFarrowingOf(current.sow_id, req.farmId, req.params.id);
      if (lastFarrowing && nextBreedingDate <= lastFarrowing) {
        return res.status(400).json({
          success: false,
          message: `The breeding date must be after her last farrowing (${readableDate(lastFarrowing)}).`,
        });
      }
      const nursing = nursingBreedError(
        await latestLitterOf(current.sow_id, req.farmId, req.params.id),
        nextBreedingDate
      );
      if (nursing) {
        return res.status(409).json({ success: false, reason: nursing.reason, message: nursing.message });
      }
    }
    // A corrected farrowing date stays before her weaning.
    if (isFarrowingEdit && current.weaned_on && farrowingValue.farrowingDate >= current.weaned_on) {
      return res.status(400).json({
        success: false,
        message: `The farrowing date must be before her weaning (${readableDate(current.weaned_on)}).`,
      });
    }

    if (body.boarId !== undefined) {
      const boarError = await checkBoar(pool, String(body.boarId).trim(), req);
      if (boarError) {
        return res.status(boarError.status).json({ success: false, message: boarError.message });
      }
    }

    const setClauses = ["updated_at = now()"];
    const values = [];

    if (body.breedingDate !== undefined) {
      values.push(body.breedingDate);
      setClauses.push(`breeding_date = $${values.length}`);
    }
    // A pregnancy confirmed while its breeding date was still in the future
    // (only possible before confirmPregnancy rejected that) was confirmed
    // before the breeding happened. Correcting its date puts it back to
    // "pending" so the Owner re-confirms with the existing Confirm action —
    // a recorded breeding is never an implicit confirmation.
    const resetPrematureConfirmation =
      breedingDateChanged &&
      !current.completed &&
      current.pregnancy_status === "confirmed" &&
      current.breeding_date > manilaToday();
    if (resetPrematureConfirmation) {
      setClauses.push(`pregnancy_status = 'pending'`);
      setClauses.push(
        `pregnancy_decided_by_uid = NULL, pregnancy_decided_by_name = NULL, pregnancy_decided_by_role = NULL, pregnancy_decided_at = NULL`
      );
    }
    // Keep the attempt history in step: only the CURRENT (newest) attempt's
    // date follows the edited breeding date (and, on a reset above, its
    // result goes back to pending); earlier attempts are untouched.
    if (breedingDateChanged && Array.isArray(current.breeding_attempts) && current.breeding_attempts.length > 0) {
      let nextAttempts = withCurrentAttemptDate(current.breeding_attempts, body.breedingDate);
      if (resetPrematureConfirmation) nextAttempts = withLastAttempt(nextAttempts, "pending");
      values.push(JSON.stringify(nextAttempts));
      setClauses.push(`breeding_attempts = $${values.length}`);
    }
    if (days !== undefined) {
      values.push(days);
      setClauses.push(`gestation_days = $${values.length}`);
    }
    if (body.boarId !== undefined) {
      values.push(String(body.boarId).trim());
      setClauses.push(`boar_id = $${values.length}`);
    }
    if (typeof body.notes === "string" && !isFarrowingEdit) {
      values.push(body.notes.trim());
      setClauses.push(`notes = $${values.length}`);
    }
    if (isFarrowingEdit) {
      values.push(farrowingValue.farrowingDate);
      setClauses.push(`farrowing_date = $${values.length}`);
      values.push(farrowingValue.totalBorn);
      setClauses.push(`total_born = $${values.length}`);
      values.push(farrowingValue.bornAlive);
      setClauses.push(`born_alive = $${values.length}`);
      values.push(farrowingValue.stillborn);
      setClauses.push(`stillborn = $${values.length}`);
      values.push(farrowingValue.mummified);
      setClauses.push(`mummified = $${values.length}`);
      values.push(farrowingValue.farrowingNotes);
      setClauses.push(`farrowing_notes = $${values.length}`);
    }
    let nextExpectedFarrowing = null;
    if (body.breedingDate !== undefined || days !== undefined) {
      nextExpectedFarrowing = computeEFD(body.breedingDate ?? current.breeding_date, days ?? current.gestation_days);
      values.push(nextExpectedFarrowing);
      setClauses.push(`expected_farrowing_date = $${values.length}`);
    }

    values.push(req.params.id);

    // Computed BEFORE the UPDATE, from `current` vs the validated `body` —
    // the only fields that change something the Caretaker operationally
    // relies on. `notes`/`farrowingNotes`-only edits are deliberately
    // excluded (administrative annotations, not an operational fact), same
    // convention as healthAssessmentController.js's isMeaningfulAssessmentChange.
    const meaningfulBreedingEdit =
      !isFarrowingEdit &&
      ((body.breedingDate !== undefined && body.breedingDate !== current.breeding_date) ||
        (days !== undefined && days !== current.gestation_days) ||
        (body.boarId !== undefined && String(body.boarId).trim() !== current.boar_id));
    const meaningfulFarrowingEdit =
      isFarrowingEdit &&
      (farrowingValue.farrowingDate !== current.farrowing_date ||
        farrowingValue.totalBorn !== current.total_born ||
        farrowingValue.bornAlive !== current.born_alive ||
        farrowingValue.stillborn !== current.stillborn ||
        farrowingValue.mummified !== current.mummified);
    const meaningfulChange = meaningfulBreedingEdit || meaningfulFarrowingEdit;

    // What moved with this edit — said back to the Owner and the caretaker.
    const moved = { plans: 0, heatTasks: 0, days: 0 };
    const saved = await withTransaction(async (client) => {
      const { rows: updatedRows } = await client.query(
        `UPDATE breedings SET ${setClauses.join(", ")} WHERE id = $${values.length} RETURNING ${SELECT_COLUMNS}`,
        values
      );
      // A corrected breeding date keeps this attempt's heat checks with it.
      if (breedingDateChanged) {
        await client.query(
          `UPDATE pregnancy_checks SET attempt_date = $1 WHERE breeding_id = $2 AND attempt_date = $3`,
          [body.breedingDate, req.params.id, current.breeding_date]
        );
        const shift = daysBetween(current.breeding_date, body.breedingDate);
        // Her open Heat Check tasks follow her heat check window.
        if (!current.completed) {
          const heat = await client.query(
            `UPDATE tasks SET due_date = due_date + $2::int, updated_at = now()
             WHERE sow_id = $1 AND action = 'heat_check' AND NOT completed`,
            [current.sow_id, shift]
          );
          moved.heatTasks = heat.rowCount ?? 0;
        }
        // Her health checks on this cycle keep their date; their gestation
        // day follows the corrected breeding date.
        await client.query(
          `UPDATE health_assessments SET gestation_day = gestation_day - $2::int
           WHERE breeding_id = $1 AND gestation_day IS NOT NULL`,
          [req.params.id, shift]
        );
      }
      // A corrected breeding date / gestation length moves the expected
      // farrowing — open before-farrowing plans move with it.
      if (
        !current.completed &&
        nextExpectedFarrowing &&
        current.expected_farrowing_date &&
        nextExpectedFarrowing !== current.expected_farrowing_date
      ) {
        moved.days = daysBetween(current.expected_farrowing_date, nextExpectedFarrowing);
        moved.plans = await shiftBeforeFarrowingDates(client, req.params.id, moved.days);
      }
      // A farrowed cycle's corrected breeding date changes her real
      // gestation length — her "previous gestation days" follows.
      if (breedingDateChanged && current.completed && !isFarrowingEdit) {
        await syncPreviousGestationDays(client, current.sow_id, req.farmId);
      }
      if (isFarrowingEdit) {
        // A farrowing-record edit can change which cycle is "most recent completed".
        await syncPreviousGestationDays(client, current.sow_id, req.farmId);
        // A corrected farrowing date moves the litter's / after-farrowing
        // vaccination dates with it.
        if (farrowingValue.farrowingDate !== current.farrowing_date) {
          if (current.farrowing_date && farrowingValue.farrowingDate) {
            const { rows: openRows } = await client.query(
              `SELECT COUNT(*)::int AS n FROM vaccination_records
               WHERE breeding_id = $1 AND NOT completed AND scheduled_date IS NOT NULL
                 AND (type = 'piglet' OR (type = 'sow' AND timing_key = ANY($2)))`,
              [req.params.id, AFTER_KEYS]
            );
            moved.plans = openRows[0]?.n ?? 0;
            moved.days = daysBetween(current.farrowing_date, farrowingValue.farrowingDate);
          }
          await syncVaccinationDatesToFarrowing(client, req.params.id, farrowingValue.farrowingDate);
        }
        await removePigletPlansIfNoLitter(client, req.params.id, farrowingValue.bornAlive);
        await autoPlanWeaning(client, req.params.id, farrowingValue.farrowingDate, farrowingValue.bornAlive);
        // No live piglets: nothing to wean.
        if (Number(farrowingValue.bornAlive) === 0) {
          await client.query(`UPDATE breedings SET weaned_on = NULL, litter_end_reason = NULL WHERE id = $1`, [req.params.id]);
        }
      }
      return updatedRows[0];
    });

    // Notify the sow's assigned Caretaker on a genuinely meaningful edit —
    // covers both a basic breeding-info edit (2A) and a farrowing-record edit
    // (2D), reusing the SAME type: both are "the breeding record changed",
    // and inventing a second type for essentially the same event would just
    // be noise. Never fires for a no-op (identical value re-sent) or a
    // notes/farrowingNotes-only edit.
    if (meaningfulChange) {
      try {
        // Told to the caretaker picked to farrow this pregnancy, if any.
        const assignedTo = current.farrowing_caretaker_id ?? null;
        if (assignedTo) {
          await notifyCaretaker(assignedTo, req.farmId, "breedingUpdatedByOwner", {
            sowId: current.sow_id,
            breedingId: req.params.id,
            sowNumber: current.sow_number,
            expectedFarrowingDate: saved.expected_farrowing_date,
            // Her care dates moved with it (days; + later / - earlier).
            movedDays: moved.plans + moved.heatTasks > 0 ? moved.days || 0 : 0,
          });
        }
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, breeding: serializeBreeding(saved), moved });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update breeding." });
  }
};

// ── Pregnancy decisions: Confirm / Unsuccessful ──────────────────────────
// The Owner, or a caretaker the Owner allowed (caretakers.can_decide_pregnancy)
// on their own sow. Same effect either way; who decided is saved on the
// breeding. The other party is told.

/** The decision's state change. `actor` = { uid, name, role }. Returns
 *  { saved, changed } or { error: { status, message } }. */
/** Why the Owner marked her not pregnant (saved on that attempt). */
const NOT_PREGNANT_REASONS = ["heat-seen", "other"];

/** "Not pregnant" before Day 18: nobody can tell yet — unless heat was
 *  already recorded for this attempt. (A breeding entered by mistake is
 *  deleted instead.) */
const notPregnantTooEarlyError = async (current, today) => {
  if (!confirmTooEarlyError(current.breeding_date, today)) return null;
  const { rows } = await pool.query(
    `SELECT 1 FROM pregnancy_checks
      WHERE breeding_id = $1 AND attempt_date = $2 AND result IN ('heat', 'not-pregnant')
      LIMIT 1`,
    [current.id, current.breeding_date]
  );
  if (rows.length > 0) return null;
  return confirmTooEarlyError(current.breeding_date, today).replace("to confirm", "to decide");
};

const applyDecision = async (current, decision, actor, farmId, reason = null) => {
  const toConfirmed = decision === "confirmed";
  // A pregnancy can't be confirmed for a breeding that hasn't happened yet.
  if (toConfirmed && current.breeding_date > manilaToday()) {
    return {
      error: { status: 400, message: `A pregnancy can't be confirmed before its breeding date (${readableDate(current.breeding_date)}).` },
    };
  }
  // Nobody can tell before the first heat check (Day 18).
  const tooEarly = toConfirmed
    ? confirmTooEarlyError(current.breeding_date, manilaToday())
    : current.pregnancy_status === "unsuccessful"
      ? null
      : await notPregnantTooEarlyError(current, manilaToday());
  if (tooEarly) return { error: { status: 400, message: tooEarly } };
  // Captured BEFORE the update: a repeated call must not re-notify (or plan
  // the pen transfer again).
  const changed = current.pregnancy_status !== decision;
  const saved = await withTransaction(async (client) => {
    const { rows: sowBefore } = await client.query(`SELECT status FROM sows WHERE id = $1`, [current.sow_id]);
    const nextAttempts = withLastAttempt(current.breeding_attempts, decision);
    // Why she's not pregnant, kept on that attempt.
    if (!toConfirmed && reason && nextAttempts.length > 0) nextAttempts[nextAttempts.length - 1].reason = reason;
    const { rows: updatedRows } = await client.query(
      `UPDATE breedings SET pregnancy_status = $1, breeding_attempts = $2,
         pregnancy_decided_by_uid = $3, pregnancy_decided_by_name = $4, pregnancy_decided_by_role = $5,
         pregnancy_decided_at = now(), updated_at = now()
       WHERE id = $6 RETURNING ${SELECT_COLUMNS}`,
      [decision, JSON.stringify(nextAttempts), actor.uid, actor.name, actor.role, current.id]
    );
    await setSowStatus(client, current.sow_id, farmId, toConfirmed ? "In Gestation" : "Open");
    // Every pregnant sow is moved to a farrowing pen — plan it now, the pen
    // cleaning before it, and her litter's Weaning after it.
    if (toConfirmed && changed) {
      await autoPlanPenTransfer(client, updatedRows[0]);
      await autoPlanPenCleaning(client, updatedRows[0]);
      // Her litter's Weaning too — it waits for the farrowing day.
      await autoPlanWeaningPending(client, updatedRows[0]);
    }
    // What this did, for Undo: the plans it made (only those), her status.
    if (changed) {
      const { rows: made } = await client.query(
        `SELECT id FROM vaccination_records WHERE breeding_id = $1 AND created_at = now()`,
        [current.id]
      );
      const { rows: withSnap } = await client.query(
        `UPDATE breedings SET undo_snapshot = $2 WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
        [
          current.id,
          snapshotOf(toConfirmed ? "confirm" : "notpreg", actor.uid, {
            sowStatus: sowBefore[0]?.status ?? null,
            createdPlanIds: made.map((r) => r.id),
          }),
        ]
      );
      return withSnap[0];
    }
    return updatedRows[0];
  });
  return { saved, changed };
};

// POST /api/breedings/:id/lost — Owner. A confirmed pregnancy that ended
// before farrowing (returned to heat / aborted / other): kept as a failed
// breeding (Needs Rebreeding), not deleted — see utils/pregnancyLoss.js.
// Body { lostDate: "YYYY-MM-DD", reason }.
const markPregnancyLost = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (current.completed || current.pregnancy_status !== "confirmed") {
      return res.status(409).json({
        success: false,
        message: "Only a confirmed pregnancy that hasn't farrowed can be marked lost.",
      });
    }
    const body = req.body || {};
    if (!LOST_REASONS.includes(body.reason)) {
      return res.status(400).json({ success: false, message: `reason must be one of: ${LOST_REASONS.join(", ")}.` });
    }
    const lostDate = body.lostDate;
    const dateError = validateEventDate(lostDate, "lostDate");
    if (dateError) return res.status(400).json({ success: false, message: dateError });
    if (lostDate < current.breeding_date) {
      return res.status(400).json({
        success: false,
        message: `The date can't be before the breeding date (${readableDate(current.breeding_date)}).`,
      });
    }
    // "Didn't farrow by her due date" — only once her due date has come.
    if (body.reason === "not-farrowed" && lostDate < current.expected_farrowing_date) {
      return res.status(400).json({
        success: false,
        message: `Her due date is ${readableDate(current.expected_farrowing_date)}. You can choose "She didn't farrow by her due date" from then.`,
      });
    }
    // "Other" — a short note of what happened is needed.
    const lostNote = typeof body.note === "string" ? body.note.trim().slice(0, LOST_NOTE_MAX) : "";
    if (body.reason === "other" && !lostNote) {
      return res.status(400).json({ success: false, message: "Please write what happened." });
    }

    const decidedBy = {
      uid: req.user.uid,
      name: req.userProfile?.displayName || req.userProfile?.email || "Owner",
      role: "Owner",
    };
    const saved = await withTransaction(async (client) => {
      await endPregnancy(
        client,
        current,
        { lostDate, lostReason: body.reason, lostNote: lostNote || undefined, decidedBy },
        SELECT_COLUMNS,
      );
      await setSowStatus(client, current.sow_id, req.farmId, "Open");
      // Moved to the farrowing pen before it was lost: back to her pen (optional).
      const backPen = cleanPen(body.backPen);
      if (backPen) await moveBack(client, current.id, backPen, lostDate);
      // For Undo: her farrowing hand-over and who had confirmed her.
      const { rows: withSnap } = await client.query(
        `UPDATE breedings SET undo_snapshot = $2 WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
        [
          current.id,
          snapshotOf("lost", req.user.uid, {
            farrowingCaretakerId: current.farrowing_caretaker_id ?? null,
            decided: {
              uid: current.pregnancy_decided_by_uid ?? null,
              name: current.pregnancy_decided_by_name ?? null,
              role: current.pregnancy_decided_by_role ?? null,
              at: toISO(current.pregnancy_decided_at),
            },
          }),
        ]
      );
      return withSnap[0];
    });

    try {
      // Told to the caretaker picked to farrow this pregnancy, if any.
        const assignedTo = current.farrowing_caretaker_id ?? null;
      if (assignedTo) {
        await notifyCaretaker(assignedTo, req.farmId, "breedingUnsuccessfulByOwner", {
          sowId: current.sow_id,
          breedingId: req.params.id,
          sowNumber: current.sow_number,
        });
      }
    } catch (notifyError) {
      console.error(notifyError);
    }
    res.json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to mark the pregnancy lost." });
  }
};

// POST /api/breedings/:id/confirm
const confirmPregnancy = (req, res) => ownerDecision(req, res, "confirmed");
// POST /api/breedings/:id/unsuccessful { reason?: "heat-seen" | "other" }
const markUnsuccessful = (req, res) => ownerDecision(req, res, "unsuccessful");

// POST /api/breedings/:id/undo-unsuccessful — Owner. "Undo" right after
// marking her not pregnant: back to Awaiting Check (her heat checks stay).
// Only while she hasn't been bred again.
const undoUnsuccessful = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    const result = await takeBackNotPregnant(current, actorOf(req, "Owner"));
    if (result.error) return res.status(409).json({ success: false, message: result.error });
    res.json({ success: true, breeding: serializeBreeding(result.saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to undo." });
  }
};

/** Not pregnant taken back: waiting for her check again (her heat checks
 *  stay). Not for a pregnancy lost, or archiving — they have their own. */
const takeBackNotPregnant = async (current, actor) => {
  const attempts = Array.isArray(current.breeding_attempts) ? current.breeding_attempts : [];
  const lastAttempt = attempts[attempts.length - 1] ?? {};
  if (current.completed || current.pregnancy_status !== "unsuccessful" || lastAttempt.lostDate) {
    return { error: "Only a breeding marked not pregnant can be undone." };
  }
  const next = withLastAttempt(attempts, "pending");
  if (next.length > 0) delete next[next.length - 1].reason;
  const { rows: updated } = await pool.query(
    `UPDATE breedings SET pregnancy_status = 'pending', breeding_attempts = $1,
       pregnancy_decided_by_uid = NULL, pregnancy_decided_by_name = NULL, pregnancy_decided_by_role = NULL,
       pregnancy_decided_at = NULL, undo_snapshot = NULL, corrections = corrections || $3::jsonb, updated_at = now()
     WHERE id = $2 RETURNING ${SELECT_COLUMNS}`,
    [JSON.stringify(next), current.id, correctionNote("removed-notpreg", actor)]
  );
  return { saved: updated[0] };
};

/** Confirmed by mistake: waiting for her check again. The plans the
 *  confirmation made (pen transfer, pen cleaning, weaning) go — unless one
 *  was already done. */
const takeBackConfirm = async (current, actor) => {
  const snap = current.undo_snapshot;
  if (current.completed || current.pregnancy_status !== "confirmed" || snap?.kind !== "confirm") {
    return { status: 409, error: "Only her latest confirmation can be taken back." };
  }
  const planIds = Array.isArray(snap.createdPlanIds) ? snap.createdPlanIds : [];
  if (planIds.length > 0) {
    const { rows: done } = await pool.query(
      `SELECT name FROM vaccination_records WHERE id = ANY($1::text[]) AND completed LIMIT 1`,
      [planIds]
    );
    if (done[0]) {
      return { status: 409, error: `"${done[0].name}" was already marked done. Undo it in Vaccination & Care first.` };
    }
  }
  const saved = await withTransaction(async (client) => {
    if (planIds.length > 0) {
      await client.query(`DELETE FROM tasks WHERE vaccination_record_id = ANY($1::text[]) AND NOT completed`, [planIds]);
      await client.query(`DELETE FROM vaccination_records WHERE id = ANY($1::text[]) AND NOT completed`, [planIds]);
    }
    const { rows } = await client.query(
      `UPDATE breedings SET pregnancy_status = 'pending', breeding_attempts = $2,
         pregnancy_decided_by_uid = NULL, pregnancy_decided_by_name = NULL, pregnancy_decided_by_role = NULL,
         pregnancy_decided_at = NULL, undo_snapshot = NULL, corrections = corrections || $3::jsonb, updated_at = now()
       WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
      [current.id, JSON.stringify(withLastAttempt(current.breeding_attempts, "pending")), correctionNote("removed-confirm", actor)]
    );
    if (snap.sowStatus) await setSowStatus(client, current.sow_id, current.farm_id, snap.sowStatus);
    return rows[0];
  });
  return { saved };
};

/** Pregnancy lost by mistake: pregnant again — her plans and their tasks
 *  back, her farrowing hand-over too. Not once she's been bred again. */
const takeBackLost = async (current, actor) => {
  const attempts = Array.isArray(current.breeding_attempts) ? current.breeding_attempts : [];
  const lastAttempt = attempts[attempts.length - 1] ?? {};
  if (
    current.completed ||
    current.pregnancy_status !== "unsuccessful" ||
    !lastAttempt.lostDate ||
    lastAttempt.lostReason === ARCHIVED_REASON
  ) {
    return { status: 409, error: "Only her latest pregnancy lost can be taken back." };
  }
  const snap = current.undo_snapshot?.kind === "lost" ? current.undo_snapshot : null;
  const next = withLastAttempt(attempts, "confirmed");
  if (next.length > 0) {
    const a = next[next.length - 1];
    delete a.lostDate;
    delete a.lostReason;
    delete a.lostNote;
  }
  const saved = await withTransaction(async (client) => {
    // Her pen as before the loss (if she was moved back).
    await undoMoveBack(client, current.id);
    const { rows } = await client.query(
      `UPDATE breedings SET pregnancy_status = 'confirmed', breeding_attempts = $2,
         farrowing_caretaker_id = COALESCE($3, farrowing_caretaker_id),
         pregnancy_decided_by_uid = COALESCE($4, pregnancy_decided_by_uid),
         pregnancy_decided_by_name = COALESCE($5, pregnancy_decided_by_name),
         pregnancy_decided_by_role = COALESCE($6, pregnancy_decided_by_role),
         pregnancy_decided_at = COALESCE($7::timestamptz, pregnancy_decided_at),
         undo_snapshot = NULL, corrections = corrections || $8::jsonb, updated_at = now()
       WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
      [
        current.id,
        JSON.stringify(next),
        snap?.farrowingCaretakerId ?? null,
        snap?.decided?.uid ?? null,
        snap?.decided?.name ?? null,
        snap?.decided?.role ?? null,
        snap?.decided?.at ?? null,
        correctionNote("removed-lost", actor),
      ]
    );
    await restoreNotNeeded(client, { breedingId: current.id, reasons: ["pregnancy-lost"] });
    await setSowStatus(client, current.sow_id, current.farm_id, "In Gestation");
    return rows[0];
  });
  return { saved };
};

// POST /api/breedings/:id/undo-confirm — Owner: Undo / Remove (mistake).
const undoConfirm = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) return res.status(404).json({ success: false, message: "Breeding not found." });
    const result = await takeBackConfirm(current, actorOf(req, "Owner"));
    if (result.error) return res.status(result.status).json({ success: false, message: result.error });
    res.json({ success: true, breeding: serializeBreeding(result.saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to undo." });
  }
};

// POST /api/breedings/:id/undo-lost — Owner: Undo / Remove (mistake).
const undoLost = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) return res.status(404).json({ success: false, message: "Breeding not found." });
    const result = await takeBackLost(current, actorOf(req, "Owner"));
    if (result.error) return res.status(result.status).json({ success: false, message: result.error });
    res.json({ success: true, breeding: serializeBreeding(result.saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to undo." });
  }
};

/** A caretaker's own breeding on their own sow (or null). */
const myBreeding = async (req) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid);
  if (!caretaker) return null;
  const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
  const current = rows[0];
  if (!current || current.farm_id !== caretaker.farm_id) return null;
  const { rows: sowRows } = await pool.query(`SELECT farm_id, archived, assigned_to FROM sows WHERE id = $1`, [current.sow_id]);
  if (!isAssignedSow(sowRows[0] ?? null, caretaker)) return null;
  return { caretaker, current };
};

// POST /api/breedings/mine/:id/undo-confirm and /mine/:id/undo-unsuccessful —
// the caretaker's own decision, within 5 minutes.
const undoMyDecision = async (req, res, kind) => {
  try {
    const mine = await myBreeding(req);
    if (!mine) return res.status(404).json({ success: false, message: "Breeding not found." });
    const { current } = mine;
    if (!ownFreshChange(current, kind, req.user.uid)) return res.status(403).json(TOO_LATE);
    const actor = actorOf(req, "Caretaker");
    const result = kind === "confirm" ? await takeBackConfirm(current, actor) : await takeBackNotPregnant(current, actor);
    if (result.error) return res.status(result.status ?? 409).json({ success: false, message: result.error });
    res.json({ success: true, breeding: serializeBreeding(result.saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to undo." });
  }
};
const undoMyConfirm = (req, res) => undoMyDecision(req, res, "confirm");
const undoMyUnsuccessful = (req, res) => undoMyDecision(req, res, "notpreg");

const ownerDecision = async (req, res, decision) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    const actor = { uid: req.user.uid, name: req.userProfile?.displayName || req.userProfile?.email || "Owner", role: "Owner" };
    const reason = NOT_PREGNANT_REASONS.includes(req.body?.reason) ? req.body.reason : null;
    const result = await applyDecision(current, decision, actor, req.farmId, reason);
    if (result.error) return res.status(result.error.status).json({ success: false, message: result.error.message });

    if (result.changed) {
      try {
        // Told to the caretaker picked to farrow this pregnancy, if any.
        const assignedTo = current.farrowing_caretaker_id ?? null;
        if (assignedTo) {
          await notifyCaretaker(
            assignedTo,
            req.farmId,
            decision === "confirmed" ? "pregnancyConfirmedByOwner" : "breedingUnsuccessfulByOwner",
            { sowId: current.sow_id, breedingId: req.params.id, sowNumber: current.sow_number }
          );
        }
      } catch (notifyError) {
        console.error(notifyError);
      }
    }
    res.json({ success: true, breeding: serializeBreeding(result.saved) });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ success: false, message: decision === "confirmed" ? "Failed to confirm pregnancy." : "Failed to update breeding." });
  }
};

// POST /api/breedings/mine/:id/confirm and /mine/:id/unsuccessful — a
// caretaker with the Owner's "decide pregnancy" switch on, on their own sow,
// for a breeding waiting for its check. They still can't edit, delete or
// rebreed.
const confirmMyPregnancy = (req, res) => caretakerDecision(req, res, "confirmed");
const markMyUnsuccessful = (req, res) => caretakerDecision(req, res, "unsuccessful");

const caretakerDecision = async (req, res, decision) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) return res.status(404).json({ success: false, message: "Breeding not found." });
    if (caretaker.can_decide_pregnancy !== true) {
      return res.status(403).json({ success: false, message: "Only the Owner can confirm pregnancies on this farm." });
    }
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || current.farm_id !== caretaker.farm_id) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    const { rows: sowRows } = await pool.query(`SELECT farm_id, archived FROM sows WHERE id = $1`, [current.sow_id]);
    if (!isAssignedSow(sowRows[0] ?? null, caretaker)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (current.completed || current.pregnancy_status !== "pending") {
      return res.status(409).json({ success: false, message: "This breeding isn't waiting for a pregnancy check." });
    }
    const name = req.userProfile?.displayName || req.userProfile?.email || "Caretaker";
    const result = await applyDecision(current, decision, { uid: req.user.uid, name, role: "Caretaker" }, caretaker.farm_id);
    if (result.error) return res.status(result.error.status).json({ success: false, message: result.error.message });

    try {
      await pool.query(
        `INSERT INTO notifications (type, farm_id, owner_id, sow_id, breeding_id, data) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          decision === "confirmed" ? "pregnancyConfirmedByCaretaker" : "breedingUnsuccessfulByCaretaker",
          current.farm_id,
          current.owner_id,
          current.sow_id,
          current.id,
          JSON.stringify({ caretakerName: name, sowNumber: current.sow_number }),
        ]
      );
    } catch (notifyError) {
      console.error(notifyError);
    }
    res.json({ success: true, breeding: serializeBreeding(result.saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update breeding." });
  }
};

// POST /api/breedings/:id/rebreed — single-table (breeding only; the
// original never touches the sow here either), so no transaction is needed.
const rebreed = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [
      req.params.id,
    ]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }

    // Rebreeding is only for an unsuccessful, not-yet-farrowed breeding.
    if (current.completed) {
      return res.status(409).json({
        success: false,
        message: "This breeding already has a farrowing record and cannot be rebred.",
      });
    }
    if (current.pregnancy_status !== "unsuccessful") {
      return res.status(409).json({
        success: false,
        message: "Only an unsuccessful breeding can be rebred. Mark it unsuccessful first.",
      });
    }

    const body = req.body || {};
    if (!body.breedingDate) {
      return res.status(400).json({
        success: false,
        message: "breedingDate (YYYY-MM-DD) is required.",
      });
    }
    // The new attempt can't be in the future or before the failed attempt.
    const attemptsSoFar = Array.isArray(current.breeding_attempts) ? current.breeding_attempts : [];
    const failedAttemptDate =
      (attemptsSoFar.length > 0 && attemptsSoFar[attemptsSoFar.length - 1].date) || current.breeding_date;
    const rebreedDateError = validateEventDate(body.breedingDate, "breedingDate", {
      notBefore: failedAttemptDate,
      notBeforeLabel: "the unsuccessful breeding attempt",
    });
    if (rebreedDateError) {
      return res.status(400).json({ success: false, message: rebreedDateError });
    }

    const boarId = (body.boarId ? String(body.boarId) : current.boar_id || "").trim();

    // Validate only an explicitly-chosen new boar; a carried-over boarId from
    // the previous attempt is left as-is even if that boar was since archived.
    if (body.boarId) {
      const boarError = await checkBoar(pool, boarId, req);
      if (boarError) {
        return res.status(boarError.status).json({ success: false, message: boarError.message });
      }
    }

    const attempts = Array.isArray(current.breeding_attempts) ? [...current.breeding_attempts] : [];
    attempts.push({ date: body.breedingDate, boarId, result: "pending" });

    const { rows: updatedRows } = await pool.query(
      `UPDATE breedings SET breeding_date = $1, boar_id = $2, pregnancy_status = 'pending',
         expected_farrowing_date = $3, breeding_attempts = $4, pregnancy_decided_by_uid = NULL,
         pregnancy_decided_by_name = NULL, pregnancy_decided_by_role = NULL, pregnancy_decided_at = NULL,
         updated_at = now()
       WHERE id = $5 RETURNING ${SELECT_COLUMNS}`,
      [
        body.breedingDate,
        boarId,
        computeEFD(body.breedingDate, current.gestation_days),
        JSON.stringify(attempts),
        req.params.id,
      ]
    );

    const saved = updatedRows[0];

    // Always a genuine new breeding attempt on this SAME breeding row — the
    // app never creates a second breeding row for a rebreed (confirmed by
    // the UPDATE above, not an INSERT), so there is no "no-op rebreed" case
    // to guard against: a new breeding_attempts entry is appended every time.
    try {
      // Told to the caretaker picked to farrow this pregnancy, if any.
        const assignedTo = current.farrowing_caretaker_id ?? null;
      if (assignedTo) {
        await notifyCaretaker(assignedTo, req.farmId, "rebreedingRecordedByOwner", {
          sowId: current.sow_id,
          breedingId: req.params.id,
          sowNumber: current.sow_number,
          expectedFarrowingDate: saved.expected_farrowing_date,
        });
      }
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to rebreed sow." });
  }
};

// DELETE /api/breedings/:id — hard delete. Farm-scoped.
//
// Unlike the Firestore version this replaces, this never silently deletes a
// breeding that still has historical health-assessment records: PostgreSQL's
// health_assessments.breeding_id has ON DELETE RESTRICT, and the explicit
// pre-check below is now the sole, authoritative check — healthAssessmentController.js
// is fully migrated, so its table is live, not a frozen bulk-migration
// snapshot. An earlier Firestore fallback here (for when that controller was
// not yet migrated) has been removed — it was not just redundant but a
// latent correctness risk: a health assessment properly deleted via the
// PostgreSQL-based healthAssessmentController.js is never removed from
// Firestore, so that fallback could have reported stale history for a
// breeding PostgreSQL correctly says has none.
const deleteBreeding = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT farm_id, owner_id, sow_id, sow_number, pregnancy_status, completed,
              breeding_date::text AS breeding_date
         FROM breedings WHERE id = $1`,
      [req.params.id]
    );
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }

    // "Delete this cycle" from her Reproductive History — the Owner saw what
    // it erases and typed the code (?withRecords=true): the cycle goes with
    // its farrowing, heat checks, health checks and care.
    const withRecords = req.query?.withRecords === "true";
    if (withRecords) {
      try {
        await withTransaction(async (client) => {
          const id = req.params.id;
          const [{ rows: otherActiveRows }, { rows: laterRows }] = await Promise.all([
            client.query(
              `SELECT 1 FROM breedings WHERE sow_id = $1 AND id != $2 AND farm_id = $3 AND NOT completed LIMIT 1`,
              [current.sow_id, id, req.farmId]
            ),
            client.query(
              `SELECT 1 FROM breedings WHERE sow_id = $1 AND id != $2 AND breeding_date >= $3::date LIMIT 1`,
              [current.sow_id, id, current.breeding_date]
            ),
          ]);
          // Her current cycle: its open heat-check tasks go too.
          if (!current.completed) {
            await client.query(
              `DELETE FROM tasks WHERE sow_id = $1 AND action = 'heat_check' AND NOT completed`,
              [current.sow_id]
            );
          }
          await client.query(
            `DELETE FROM health_assessment_activities
              WHERE health_assessment_id IN (SELECT id FROM health_assessments WHERE breeding_id = $1)`,
            [id]
          );
          await client.query(`DELETE FROM health_assessments WHERE breeding_id = $1`, [id]);
          // Care plans (their tasks follow: ON DELETE CASCADE).
          await client.query(`DELETE FROM vaccination_records WHERE breeding_id = $1`, [id]);
          await client.query(`DELETE FROM pregnancy_checks WHERE breeding_id = $1`, [id]);
          await client.query(`DELETE FROM breedings WHERE id = $1`, [id]);
          // An older cycle leaves her stage as it is; her latest / current
          // one (nothing else going on) leaves her Open.
          if (otherActiveRows.length === 0 && (!current.completed || laterRows.length === 0)) {
            await setSowStatus(client, current.sow_id, req.farmId, "Open");
          }
        });
      } catch (txError) {
        if (isForeignKeyViolation(txError)) {
          return res.status(409).json({
            success: false,
            message: "Some records of this cycle could not be removed, so nothing was deleted. Please try again.",
          });
        }
        throw txError;
      }
    }

    if (!withRecords) {
      const { rows: pgAssessmentRows } = await pool.query(
        `SELECT 1 FROM health_assessments WHERE breeding_id = $1 LIMIT 1`,
        [req.params.id]
      );
      const hasHistory = pgAssessmentRows.length > 0;
      if (hasHistory) {
        return res.status(409).json({
          success: false,
          message:
            "This breeding has health assessment records and cannot be deleted. Remove them first.",
        });
      }

      // Care already given on this cycle is kept — say so plainly.
      const { rows: doneCareRows } = await pool.query(
        `SELECT 1 FROM vaccination_records WHERE breeding_id = $1 AND completed LIMIT 1`,
        [req.params.id]
      );
      if (doneCareRows.length > 0) {
        return res.status(409).json({
          success: false,
          message:
            "This breeding has care marked as done (e.g. Transfer to Farrowing Pen). Undo or delete it in Vaccination & Care first.",
        });
      }

      try {
        await withTransaction(async (client) => {
          const { rows: otherActiveRows } = await client.query(
            `SELECT 1 FROM breedings WHERE sow_id = $1 AND id != $2 AND farm_id = $3 AND NOT completed LIMIT 1`,
            [current.sow_id, req.params.id, req.farmId]
          );
          // Its plans not done yet (incl. the automatic farrowing-pen move) go
          // with it; their caretaker tasks follow (ON DELETE CASCADE).
          await client.query(`DELETE FROM vaccination_records WHERE breeding_id = $1 AND NOT completed`, [
            req.params.id,
          ]);
          await client.query(`DELETE FROM breedings WHERE id = $1`, [req.params.id]);
          if (otherActiveRows.length === 0) {
            await setSowStatus(client, current.sow_id, req.farmId, "Open");
          }
        });
      } catch (txError) {
        if (isForeignKeyViolation(txError)) {
          return res.status(409).json({
            success: false,
            message: "This breeding still has records linked to it and cannot be deleted. Remove them first.",
          });
        }
        throw txError;
      }
    }

    // Only a CONFIRMED pregnancy's removal materially affects the assigned
    // Caretaker's expected workflow — a known, upcoming farrowing they were
    // tracking has just been removed entirely. Deleting a merely "pending"
    // (not yet confirmed) or "unsuccessful" (already a dead end) breeding is
    // a correction/cleanup action, not something that changes what the
    // Caretaker is expected to act on — no notification for those.
    // (A farrowed cycle is history, not upcoming work — no notification.)
    if (current.pregnancy_status === "confirmed" && !current.completed) {
      try {
        // Told to the caretaker picked to farrow this pregnancy, if any.
        const assignedTo = current.farrowing_caretaker_id ?? null;
        if (assignedTo) {
          await notifyCaretaker(assignedTo, req.farmId, "breedingRemovedByOwner", {
            sowId: current.sow_id,
            sowNumber: current.sow_number,
          });
        }
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, message: "Breeding record deleted." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete breeding." });
  }
};

// POST /api/breedings/:id/farrow — record the farrowing result and complete
// the gestation. Farm-scoped. Multi-row (breeding + sow), so transactional.
const farrowBreeding = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [
      req.params.id,
    ]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (current.completed) {
      return res.status(409).json({
        success: false,
        message: "This breeding already has a farrowing record.",
      });
    }

    const { error, value } = parseFarrowingResult(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }
    // Only a confirmed pregnancy farrows.
    if (current.pregnancy_status !== "confirmed") {
      return res.status(409).json({ success: false, message: "Only a confirmed pregnancy can be recorded as farrowed." });
    }
    if (value.farrowingDate < current.breeding_date) {
      return res.status(400).json({
        success: false,
        message: `The farrowing date can't be before the breeding date (${readableDate(current.breeding_date)}).`,
      });
    }
    const dayError = farrowingDayError(current.breeding_date, value.farrowingDate);
    if (dayError) return res.status(400).json({ success: false, message: dayError });

    const farrowedBy = buildFarrowedBy("Owner", req.user.uid, req.userProfile);

    const saved = await withTransaction(async (client) => {
      const { rows: sowBefore } = await client.query(`SELECT status FROM sows WHERE id = (SELECT sow_id FROM breedings WHERE id = $1)`, [req.params.id]);
      const { rows: updatedRows } = await client.query(
        `UPDATE breedings SET completed = true, farrowing_date = $1, total_born = $2, born_alive = $3,
           stillborn = $4, mummified = $5, farrowing_notes = $6, farrowed_by_role = $7,
           farrowed_by_user_id = $8, farrowed_by_name = $9, updated_at = now()
         WHERE id = $10 RETURNING ${SELECT_COLUMNS}`,
        [
          value.farrowingDate,
          value.totalBorn,
          value.bornAlive,
          value.stillborn,
          value.mummified,
          value.farrowingNotes,
          farrowedBy.role,
          farrowedBy.userId,
          farrowedBy.name,
          req.params.id,
        ]
      );

      // This is now the sow's most recent completed cycle.
      await syncPreviousGestationDays(client, current.sow_id, req.farmId);

      // The gestation is over — free the sow unless it has another active breeding.
      const { rows: otherActiveRows } = await client.query(
        `SELECT 1 FROM breedings WHERE sow_id = $1 AND id != $2 AND farm_id = $3 AND NOT completed LIMIT 1`,
        [current.sow_id, req.params.id, req.farmId]
      );
      if (otherActiveRows.length === 0) {
        await setSowStatus(client, current.sow_id, req.farmId, "Open");
      }

      // Farrowing-day / after-farrowing vaccination records planned during
      // gestation get their dates from the actual farrowing day; any
      // farrowing-day plan ticked on the form is marked done on that day.
      await syncVaccinationDatesToFarrowing(client, req.params.id, value.farrowingDate);
      await completeFarrowingDayPlan(
        client,
        req.params.id,
        req.body?.completeVaccinationIds,
        value.farrowingDate,
        `${farrowedBy.name} • Owner`,
        req.user.uid
      );
      // Suggested care ticked as given (nothing was planned for it).
      await recordFarrowingDayGiven(
        client,
        req.params.id,
        req.body?.recordGivenNames,
        value.farrowingDate,
        `${farrowedBy.name} • Owner`,
        req.user.uid
      );
      // No live piglets: no piglet care to give.
      await removePigletPlansIfNoLitter(client, req.params.id, value.bornAlive);
      // Her litter's Weaning — planned automatically (live piglets).
      await autoPlanWeaning(client, req.params.id, value.farrowingDate, value.bornAlive);

      // For Undo: the care ticked at farrowing (done now / recorded now).
      return rememberFarrowing(client, req.params.id, req.user.uid, sowBefore[0]?.status ?? null);
    });

    // Notify the sow's assigned Caretaker, if any. Never blocks the Owner's
    // own response if it fails, and never fires when the sow has no
    // assigned Caretaker — nothing to notify.
    try {
      // Told to the caretaker picked to farrow this pregnancy, if any.
        const assignedTo = current.farrowing_caretaker_id ?? null;
      if (assignedTo) {
        await notifyCaretaker(assignedTo, req.farmId, "farrowingRecordedByOwner", {
          sowId: current.sow_id,
          breedingId: req.params.id,
          sowNumber: current.sow_number || "",
          bornAlive: value.bornAlive,
          totalBorn: value.totalBorn,
        });
      }
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to record farrowing." });
  }
};

/** After a farrowing is saved (inside its transaction): what it did, for
 *  Undo — the plans ticked done now, the given-care records made now, their
 *  tasks done now, and her status before. Returns the breeding row. */
const rememberFarrowing = async (client, breedingId, uid, sowStatus) => {
  const { rows: ticked } = await client.query(
    `SELECT id, (created_at = now()) AS made FROM vaccination_records
     WHERE breeding_id = $1 AND completed AND updated_at = now()`,
    [breedingId]
  );
  const ids = ticked.map((r) => r.id);
  const { rows: tasks } = ids.length
    ? await client.query(`SELECT id FROM tasks WHERE completed AND updated_at = now() AND vaccination_record_id = ANY($1::text[])`, [ids])
    : { rows: [] };
  const { rows } = await client.query(
    `UPDATE breedings SET undo_snapshot = $2 WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
    [
      breedingId,
      snapshotOf("farrow", uid, {
        sowStatus,
        completedIds: ticked.filter((r) => !r.made).map((r) => r.id),
        createdIds: ticked.filter((r) => r.made).map((r) => r.id),
        taskIds: tasks.map((t) => t.id),
      }),
    ]
  );
  return rows[0];
};

/** Farrowing removed (inside its transaction): the care ticked at farrowing
 *  goes back to planned; care recorded given that day is removed; their
 *  tasks are open again. Care done after farrowing stays done. */
const untickFarrowingCare = async (client, current) => {
  const snap = current.undo_snapshot?.kind === "farrow" ? current.undo_snapshot : null;
  if (!snap) return;
  const list = (v) => (Array.isArray(v) ? v : []);
  if (list(snap.completedIds).length) {
    await client.query(
      `UPDATE vaccination_records SET completed = false, completed_date = NULL, completed_by = NULL,
         completion_notes = NULL, completed_by_uid = NULL, updated_at = now()
       WHERE id = ANY($1::text[]) AND completed`,
      [list(snap.completedIds)]
    );
  }
  if (list(snap.createdIds).length) {
    await client.query(`DELETE FROM vaccination_records WHERE id = ANY($1::text[])`, [list(snap.createdIds)]);
  }
  if (list(snap.taskIds).length) {
    await client.query(
      `UPDATE tasks SET completed = false, completed_at = NULL, updated_at = now() WHERE id = ANY($1::text[])`,
      [list(snap.taskIds)]
    );
  }
};

// DELETE /api/breedings/:id/farrow — remove the farrowing record and reopen
// the gestation. Farm-scoped. Multi-row (breeding + sow), so transactional.
const deleteFarrowingRecord = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [
      req.params.id,
    ]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (!current.completed) {
      return res.status(409).json({
        success: false,
        message: "This breeding has no farrowing record to delete.",
      });
    }

    // Only her latest cycle: if she was bred again after this farrowing,
    // removing it would leave two open breedings.
    const { rows: laterRows } = await pool.query(
      `SELECT 1 FROM breedings WHERE sow_id = $1 AND id <> $2 AND breeding_date > $3 LIMIT 1`,
      [current.sow_id, current.id, current.breeding_date]
    );
    if (laterRows.length > 0) {
      return res.status(409).json({
        success: false,
        code: "LATER_BREEDING_EXISTS",
        message: "She was bred again after this farrowing. Only her latest farrowing record can be removed.",
      });
    }

    // What's true for her now: still pregnant (back to In Gestation — only
    // while she could be: up to Day 125 after breeding), or she didn't farrow
    // (her pregnancy ended → Needs Rebreeding, from the date given).
    const body = req.body || {};
    const notFarrowed = body.outcome === "not-farrowed";
    const today = manilaToday();
    const dayNow = daysBetween(current.breeding_date, today);
    if (!notFarrowed && dayNow > MAX_GESTATION_DAYS) {
      return res.status(409).json({
        success: false,
        code: "TOO_LATE_TO_BE_PREGNANT",
        message: `She's Day ${dayNow} after breeding — no sow is pregnant that long. Choose "She didn't farrow" instead.`,
      });
    }
    if (notFarrowed) {
      const dateError = validateEventDate(body.lostDate, "lostDate");
      if (dateError) return res.status(400).json({ success: false, message: dateError });
      if (body.lostDate < current.breeding_date || body.lostDate > today) {
        return res.status(400).json({
          success: false,
          message: `The date must be between her breeding date (${readableDate(current.breeding_date)}) and today.`,
        });
      }
    }

    // The exact same condition the transaction below uses to decide whether
    // to actually put the sow back "In Gestation" — reused here so the
    // notification only fires when this deletion genuinely reopens the
    // gestation, not merely because some farrowing record was removed.
    const reopensGestation = current.pregnancy_status === "confirmed" && !notFarrowed;

    const saved = await withTransaction(async (client) => {
      // The care ticked at farrowing back to planned (before re-dating).
      await untickFarrowingCare(client, current);
      const { rows: updatedRows } = await client.query(
        `UPDATE breedings SET completed = false, farrowing_date = NULL, total_born = NULL,
           born_alive = NULL, stillborn = NULL, mummified = NULL, farrowing_notes = '', weaned_on = NULL, litter_end_reason = NULL,
           farrowed_by_role = NULL, farrowed_by_user_id = NULL, farrowed_by_name = NULL,
           undo_snapshot = NULL, corrections = corrections || $2::jsonb, updated_at = now()
         WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
        [req.params.id, correctionNote("removed-farrow", actorOf(req, "Owner"))]
      );

      // This record no longer counts as completed — recompute from whatever
      // completed farrowing is now the most recent (or clear to null if none).
      await syncPreviousGestationDays(client, current.sow_id, req.farmId);

      // The pregnancy was previously confirmed — put the sow back in gestation.
      if (reopensGestation) {
        await setSowStatus(client, current.sow_id, req.farmId, "In Gestation");
      }

      // Back in gestation: after-farrowing records wait for a farrowing day again.
      await syncVaccinationDatesToFarrowing(client, req.params.id, null);
      // No litter recorded any more: her piglets' plans are plans again.
      await restoreNotNeeded(client, { breedingId: req.params.id, reasons: PIGLET_REASONS, type: "piglet" });

      // She didn't farrow: her pregnancy ended → Needs Rebreeding.
      if (notFarrowed && current.pregnancy_status === "confirmed") {
        const ended = await endPregnancy(
          client,
          updatedRows[0],
          {
            lostDate: body.lostDate,
            lostReason: "other",
            lostNote: "Farrowing record removed — she didn't farrow",
            decidedBy: {
              uid: req.user.uid,
              name: req.userProfile?.displayName || req.userProfile?.email || "Owner",
              role: "Owner",
            },
          },
          SELECT_COLUMNS,
        );
        await setSowStatus(client, current.sow_id, req.farmId, "Open");
        return ended;
      }

      return updatedRows[0];
    });

    if (reopensGestation) {
      try {
        // Told to the caretaker picked to farrow this pregnancy, if any.
        const assignedTo = current.farrowing_caretaker_id ?? null;
        if (assignedTo) {
          await notifyCaretaker(assignedTo, req.farmId, "gestationReopenedByOwner", {
            sowId: current.sow_id,
            breedingId: req.params.id,
            sowNumber: current.sow_number,
          });
        }
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete farrowing record." });
  }
};

// DELETE /api/breedings/mine/:id/farrow — the caretaker's own farrowing,
// within 5 minutes (Undo): she's back in gestation, the care ticked at
// farrowing back to planned. (Undone at once — no message to the Owner.)
const undoMyFarrowing = async (req, res) => {
  try {
    const mine = await myBreeding(req);
    if (!mine) return res.status(404).json({ success: false, message: "Breeding not found." });
    const { caretaker, current } = mine;
    if (!current.completed) return res.status(409).json({ success: false, message: "This breeding has no farrowing record." });
    if (!ownFreshChange(current, "farrow", req.user.uid)) return res.status(403).json(TOO_LATE);
    const snap = current.undo_snapshot;
    const saved = await withTransaction(async (client) => {
      await untickFarrowingCare(client, current);
      const { rows } = await client.query(
        `UPDATE breedings SET completed = false, farrowing_date = NULL, total_born = NULL,
           born_alive = NULL, stillborn = NULL, mummified = NULL, farrowing_notes = '', weaned_on = NULL, litter_end_reason = NULL,
           farrowed_by_role = NULL, farrowed_by_user_id = NULL, farrowed_by_name = NULL,
           undo_snapshot = NULL, corrections = corrections || $2::jsonb, updated_at = now()
         WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
        [current.id, correctionNote("removed-farrow", actorOf(req, "Caretaker"))]
      );
      await syncPreviousGestationDays(client, current.sow_id, caretaker.farm_id);
      await setSowStatus(client, current.sow_id, caretaker.farm_id, snap?.sowStatus || "In Gestation");
      await syncVaccinationDatesToFarrowing(client, current.id, null);
      await restoreNotNeeded(client, { breedingId: current.id, reasons: PIGLET_REASONS, type: "piglet" });
      // Taken back: its notice to the Owner goes (and with it, its line in
      // Recent Activity) — like a heat check's Undo.
      await client.query(
        `DELETE FROM notifications WHERE type = 'farrowingRecorded' AND breeding_id = $1 AND owner_id IS NOT NULL`,
        [current.id]
      );
      return rows[0];
    });
    res.json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to undo." });
  }
};

// POST /api/breedings/mine/:id/farrow — the signed-in Caretaker records a
// farrowing for one of their own farrowable breedings. Reuses the exact same
// validation/synchronization the Owner path uses.
const farrowMyBreeding = async (req, res) => {
  try {
    const resolved = await resolveMyFarrowableBreeding(req, req.params.id);
    if (resolved.status === "not_found") {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    const { caretaker, breedingRow } = resolved;
    if (breedingRow.completed) {
      return res.status(409).json({
        success: false,
        message: "This breeding already has a farrowing record.",
      });
    }

    const { error, value } = parseFarrowingResult(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }
    // Only a confirmed pregnancy farrows.
    if (breedingRow.pregnancy_status !== "confirmed") {
      return res.status(409).json({ success: false, message: "Only a confirmed pregnancy can be recorded as farrowed." });
    }
    if (value.farrowingDate < breedingRow.breeding_date) {
      return res.status(400).json({
        success: false,
        message: `The farrowing date can't be before the breeding date (${readableDate(breedingRow.breeding_date)}).`,
      });
    }
    const dayError = farrowingDayError(breedingRow.breeding_date, value.farrowingDate);
    if (dayError) return res.status(400).json({ success: false, message: dayError });

    const farrowedBy = buildFarrowedBy("Caretaker", req.user.uid, req.userProfile);

    const saved = await withTransaction(async (client) => {
      const { rows: sowBefore } = await client.query(`SELECT status FROM sows WHERE id = (SELECT sow_id FROM breedings WHERE id = $1)`, [req.params.id]);
      const { rows: updatedRows } = await client.query(
        `UPDATE breedings SET completed = true, farrowing_date = $1, total_born = $2, born_alive = $3,
           stillborn = $4, mummified = $5, farrowing_notes = $6, farrowed_by_role = $7,
           farrowed_by_user_id = $8, farrowed_by_name = $9, updated_at = now()
         WHERE id = $10 RETURNING ${SELECT_COLUMNS}`,
        [
          value.farrowingDate,
          value.totalBorn,
          value.bornAlive,
          value.stillborn,
          value.mummified,
          value.farrowingNotes,
          farrowedBy.role,
          farrowedBy.userId,
          farrowedBy.name,
          req.params.id,
        ]
      );

      await syncPreviousGestationDays(client, breedingRow.sow_id, caretaker.farm_id);

      const { rows: otherActiveRows } = await client.query(
        `SELECT 1 FROM breedings WHERE sow_id = $1 AND id != $2 AND farm_id = $3 AND NOT completed LIMIT 1`,
        [breedingRow.sow_id, req.params.id, caretaker.farm_id]
      );
      if (otherActiveRows.length === 0) {
        await setSowStatus(client, breedingRow.sow_id, caretaker.farm_id, "Open");
      }

      // Same as the Owner's farrow: date the vaccination plan, tick off the
      // farrowing-day items given at farrowing.
      await syncVaccinationDatesToFarrowing(client, req.params.id, value.farrowingDate);
      await completeFarrowingDayPlan(
        client,
        req.params.id,
        req.body?.completeVaccinationIds,
        value.farrowingDate,
        `${farrowedBy.name} • Caretaker`,
        req.user.uid
      );
      await recordFarrowingDayGiven(
        client,
        req.params.id,
        req.body?.recordGivenNames,
        value.farrowingDate,
        `${farrowedBy.name} • Caretaker`,
        req.user.uid
      );
      // No live piglets: no piglet care to give.
      await removePigletPlansIfNoLitter(client, req.params.id, value.bornAlive);
      // Her litter's Weaning — planned automatically (live piglets).
      await autoPlanWeaning(client, req.params.id, value.farrowingDate, value.bornAlive);

      // For Undo: the care ticked at farrowing (done now / recorded now).
      return rememberFarrowing(client, req.params.id, req.user.uid, sowBefore[0]?.status ?? null);
    });

    // Phase 11 — notify the Owner. Never blocks the caretaker's own farrow
    // response if it fails.
    try {
      await notifyOwner(breedingRow.owner_id, caretaker.farm_id, "farrowingRecorded", {
        caretakerName: farrowedBy.name,
        sowId: breedingRow.sow_id,
        breedingId: req.params.id,
        sowNumber: breedingRow.sow_number,
        bornAlive: value.bornAlive,
        totalBorn: value.totalBorn,
      });
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to record farrowing." });
  }
};

// POST /api/breedings/:id/farrowing-handler — the Owner hands THIS
// pregnancy's farrowing to the sow's caretaker ({ caretakerId }), or takes it
// back ({ caretakerId: null }). Only the sow's own (active) caretaker can
// receive it; assigning the sow is done first (sow update). The caretaker is
// told either way.
const setFarrowingHandler = async (req, res) => {
  try {
    const raw = req.body?.caretakerId;
    const next = raw === null || raw === undefined || raw === "" ? null : String(raw);
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (current.completed) {
      return res.status(409).json({ success: false, message: "This farrowing is already recorded." });
    }
    if (current.pregnancy_status === "unsuccessful") {
      return res.status(409).json({ success: false, message: "This breeding was unsuccessful — there is no farrowing to hand over." });
    }
    if (next) {
      // Any active caretaker of the farm (no sow assignment any more).
      const { rows: caretakerRows } = await pool.query(
        `SELECT id FROM caretakers WHERE id = $1 AND farm_id = $2 AND status = 'active'`,
        [next, req.farmId]
      );
      if (!caretakerRows[0]) {
        return res.status(400).json({ success: false, message: "Caretaker not found or not active." });
      }
    }
    const previous = current.farrowing_caretaker_id ?? null;
    const { rows: savedRows } = await pool.query(
      `UPDATE breedings SET farrowing_caretaker_id = $1, updated_at = now() WHERE id = $2 RETURNING ${SELECT_COLUMNS}`,
      [next, req.params.id]
    );
    if (previous !== next) {
      const fields = { sowId: current.sow_id, breedingId: current.id, sowNumber: current.sow_number };
      try {
        if (next) await notifyCaretaker(next, req.farmId, "farrowingHandedOver", fields);
        if (previous) await notifyCaretaker(previous, req.farmId, "farrowingTakenBack", fields);
      } catch (notifyError) {
        console.error(notifyError);
      }
    }
    res.json({ success: true, breeding: serializeBreeding(savedRows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update who records the farrowing." });
  }
};

// POST /api/breedings/:id/wean { weanedOn } — Owner-scoped. Records her
// litter's weaning (also when her piglets died or were moved to another sow):
// her litter's care ends and she can be bred again (one cycle at a time).
// Her Weaning plan is marked done that day.
/** Why her litter ended: weaned (normal), all piglets died, all gone early
 *  (sold or moved), or fostered (older records, and archiving a nursing sow). */
const LITTER_END_REASONS = ["weaned", "died", "gone", "fostered"];
/** Taken from her: where the piglets went, and why (both optional). */
const LITTER_TAKEN_TO = ["bottle", "sow", "farm", "with-her"];
const LITTER_END_WHY = ["no-milk", "sick", "sow-died", "crushing"];
/** All died: why (optional) — one reason each; "other" is typed. */
const LITTER_DIED_WHY = ["crushed", "diarrhea", "sick", "weak", "cold", "other"];
/** Gone early: what happened (optional) — sold, given to another sow, fed
 *  by bottle, or other (typed). */
const LITTER_GONE_WHY = ["sold", "to-sow", "bottle", "other"];
/** The typed "Other" reason / Gone early note. */
const LITTER_NOTE_MAX = 120;
/** Piglets are weaned from 3 weeks old. */
const WEAN_MIN_DAYS = 21;
const addDaysIso = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Her litter open again: no end recorded, her Weaning plan back to planned
 *  (or planned again if it was removed). Inside a transaction. */
const reopenLitter = async (client, current) => {
  // Her pen as before her litter ended (if she was moved back).
  await undoMoveBack(client, current.id);
  await client.query(
    `UPDATE breedings SET weaned_on = NULL, litter_end_reason = NULL, weaned_count = NULL,
       litter_taken_to = NULL, litter_taken_sow_id = NULL, litter_taken_sow_tag = NULL,
       litter_end_why = NULL, litter_end_note = NULL, undo_snapshot = NULL, updated_at = now()
     WHERE id = $1`,
    [current.id]
  );
  await client.query(
    `UPDATE vaccination_records
     SET completed = false, completed_date = NULL, completed_by = NULL, completion_notes = NULL,
       completed_by_uid = NULL, updated_at = now()
     WHERE breeding_id = $1 AND completed AND lower(trim(name)) = 'weaning'
       AND ((type = 'sow' AND timing_key = $2) OR (type = 'piglet' AND timing_key = 'd30'))`,
    [current.id, WEANING.timingKey]
  );
  await autoPlanWeaning(client, current.id, current.farrowing_date, current.born_alive);
  // Her Weaning task is open again — still the one it was given to.
  await client.query(
    `UPDATE tasks SET completed = false, completed_at = NULL, completed_by = NULL, updated_at = now()
     WHERE completed AND vaccination_record_id IN (
       SELECT id FROM vaccination_records WHERE breeding_id = $1 AND lower(trim(name)) = 'weaning' AND NOT completed)`,
    [current.id]
  );
  // Her piglets' plans were set aside by how it ended: back to plans.
  await restoreNotNeeded(client, { breedingId: current.id, reasons: PIGLET_REASONS.filter((r) => r !== "no-piglets"), type: "piglet" });
};

/** Bred again since her farrowing: her litter record can't change anymore. */
const bredSinceFarrowing = async (current) => {
  const { rows } = await pool.query(
    `SELECT 1 FROM breedings WHERE sow_id = $1 AND id <> $2 AND breeding_date > $3 LIMIT 1`,
    [current.sow_id, current.id, current.farrowing_date]
  );
  return rows.length > 0;
};
const LITTER_LOCKED = "She has been bred again, so this litter record can't be changed.";

// DELETE /api/breedings/:id/wean — Owner-scoped. Removes her litter's end
// (a mistake): her litter is nursing again and her Weaning plan is back.
const clearWeaning = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (!current.weaned_on) {
      return res.status(409).json({ success: false, message: "Her litter hasn't ended — there's nothing to remove." });
    }
    if (await bredSinceFarrowing(current)) {
      return res.status(409).json({ success: false, message: LITTER_LOCKED });
    }
    const saved = await withTransaction(async (client) => {
      await reopenLitter(client, current);
      const { rows: updated } = await client.query(
        `UPDATE breedings SET corrections = corrections || $2::jsonb WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
        [current.id, correctionNote("removed-wean", actorOf(req, "Owner"))]
      );
      return updated[0];
    });
    res.json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to remove the litter record." });
  }
};

// DELETE /api/breedings/mine/:id/wean — the caretaker's own litter end,
// within 5 minutes (Undo): nursing again, her Weaning plan back.
const undoMyWeaning = async (req, res) => {
  try {
    const mine = await myBreeding(req);
    if (!mine) return res.status(404).json({ success: false, message: "Breeding not found." });
    const { current } = mine;
    if (!current.weaned_on) return res.status(409).json({ success: false, message: "Her litter hasn't ended — there's nothing to undo." });
    if (!ownFreshChange(current, "wean", req.user.uid)) return res.status(403).json(TOO_LATE);
    if (await bredSinceFarrowing(current)) return res.status(409).json({ success: false, message: LITTER_LOCKED });
    const saved = await withTransaction(async (client) => {
      await reopenLitter(client, current);
      // Taken back: its notice to the Owner goes (and its Recent Activity line).
      await client.query(
        `DELETE FROM notifications WHERE type = 'litterEndRecorded' AND breeding_id = $1 AND owner_id IS NOT NULL`,
        [current.id]
      );
      const { rows: updated } = await client.query(
        `UPDATE breedings SET corrections = corrections || $2::jsonb WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
        [current.id, correctionNote("removed-wean", actorOf(req, "Caretaker"))]
      );
      return updated[0];
    });
    res.json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to undo." });
  }
};

// POST /api/breedings/:id/piglets-sold — Owner. Her weaned piglets were
// sold: their plans still to do aren't needed (kept). DELETE undoes it.
const setPigletsSold = async (req, res, sold) => {
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (current.litter_end_reason !== "weaned") {
      return res.status(409).json({ success: false, message: "Record her weaning first." });
    }
    const n = sold
      ? await markNotNeeded(pool, { breedingId: current.id, reason: "piglets-sold", type: "piglet" })
      : await restoreNotNeeded(pool, { breedingId: current.id, reasons: ["piglets-sold"], type: "piglet" });
    res.json({ success: true, plans: n });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save." });
  }
};
const markPigletsSold = (req, res) => setPigletsSold(req, res, true);
const undoPigletsSold = (req, res) => setPigletsSold(req, res, false);

// Owner (`caretaker` null) or a Caretaker of her farm (any non-archived
// sow of the farm — same rule as care and health checks).
const saveLitterEnd = async (req, res, caretaker = null) => {
  try {
    const weanedOn = req.body?.weanedOn;
    const dateError = validateEventDate(weanedOn, "weanedOn");
    if (dateError) return res.status(400).json({ success: false, message: dateError });
    // Why: weaned (normal), all piglets died, or moved to another sow.
    const reason = req.body?.reason ?? "weaned";
    if (!LITTER_END_REASONS.includes(reason)) {
      return res.status(400).json({ success: false, message: "reason must be weaned, died, gone or fostered." });
    }
    const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM breedings WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    let allowed = Boolean(current) && (caretaker ? current.farm_id === caretaker.farm_id : inFarm(current, req));
    if (allowed && caretaker) {
      const { rows: sowRows } = await pool.query(`SELECT archived FROM sows WHERE id = $1`, [current.sow_id]);
      allowed = Boolean(sowRows[0]) && !sowRows[0].archived;
    }
    if (!allowed) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (!current.completed || !current.farrowing_date) {
      return res.status(409).json({ success: false, message: "She hasn't farrowed in this cycle — there's no litter to wean." });
    }
    // A caretaker records it only when her Weaning task is theirs (the
    // Owner gives it, like any care plan).
    if (caretaker) {
      const { rows: mine } = await pool.query(
        `SELECT 1 FROM tasks t JOIN vaccination_records v ON v.id = t.vaccination_record_id
         WHERE v.breeding_id = $1 AND lower(trim(v.name)) = 'weaning' AND t.assigned_to = $2 LIMIT 1`,
        [current.id, caretaker.id]
      );
      if (!mine[0]) {
        return res.status(403).json({
          success: false,
          reason: "weaningNotYours",
          message: "Her weaning isn't assigned to you. Ask the farm owner.",
        });
      }
    }
    // A caretaker records it once; fixing it is the Owner's.
    if (caretaker && current.weaned_on) {
      return res.status(409).json({ success: false, message: "Her litter has already ended. Ask the farm owner to fix it." });
    }
    // Already recorded (a fix): only while she hasn't been bred again.
    if (current.weaned_on && (await bredSinceFarrowing(current))) {
      return res.status(409).json({ success: false, message: LITTER_LOCKED });
    }
    // Weaned: from 3 weeks old. All died / taken from her: from her
    // farrowing day itself (it often happens in the first days).
    if (reason === "weaned") {
      const from = addDaysIso(current.farrowing_date, WEAN_MIN_DAYS);
      if (weanedOn < from) {
        return res.status(400).json({
          success: false,
          message: `Weaning can be recorded from Day 21 (${readableDate(from)}).`,
        });
      }
    } else if (weanedOn < current.farrowing_date) {
      return res.status(400).json({
        success: false,
        message: `This can't be before she farrowed (${readableDate(current.farrowing_date)}).`,
      });
    }
    // How many weaned (weaned only, optional).
    let weanedCount = null;
    if (reason === "weaned" && req.body?.weanedCount != null && req.body.weanedCount !== "") {
      weanedCount = Number(req.body.weanedCount);
      if (!Number.isInteger(weanedCount) || weanedCount < 0 || weanedCount > 99) {
        return res.status(400).json({ success: false, message: "How many weaned must be a whole number from 0 to 99." });
      }
    }
    // Taken from her: where to and why (optional), and the other sow.
    let takenTo = null;
    let takenSowId = null;
    let takenSowTag = null;
    let why = null;
    if (reason === "fostered") {
      takenTo = req.body?.takenTo ?? null;
      if (takenTo != null && !LITTER_TAKEN_TO.includes(takenTo)) {
        return res.status(400).json({ success: false, message: "Where they went must be bottle, sow, farm or with-her." });
      }
      why = req.body?.why ?? null;
      if (why != null && !LITTER_END_WHY.includes(why)) {
        return res.status(400).json({ success: false, message: "Why must be no-milk, sick, sow-died or crushing." });
      }
      if (takenTo === "sow" && req.body?.takenSowId) {
        // Only a sow nursing right now (After Farrowing) on this farm, not her.
        const { rows: nursing } = await pool.query(
          `SELECT s.id, s.tag_id FROM sows s
           JOIN breedings b ON b.sow_id = s.id AND b.completed AND b.farrowing_date IS NOT NULL AND b.weaned_on IS NULL
           WHERE s.id = $1 AND s.farm_id = $2 AND NOT s.archived AND s.id <> $3 LIMIT 1`,
          [req.body.takenSowId, current.farm_id, current.sow_id]
        );
        if (!nursing[0]) {
          return res.status(400).json({ success: false, message: "Pick a sow that is nursing her own litter now." });
        }
        takenSowId = nursing[0].id;
        takenSowTag = nursing[0].tag_id;
      }
    }
    // All died: why; gone early: what happened (both optional, one each),
    // and the typed text when "Other".
    let note = null;
    if (reason === "died" || reason === "gone") {
      const allowed = reason === "died" ? LITTER_DIED_WHY : LITTER_GONE_WHY;
      why = req.body?.why ?? null;
      if (why != null && !allowed.includes(why)) {
        return res.status(400).json({ success: false, message: `Why must be ${allowed.join(", ")}.` });
      }
    }
    if (why === "other" && (reason === "died" || reason === "gone")) {
      const typed = typeof req.body?.note === "string" ? req.body.note.trim() : "";
      if (typed.length > LITTER_NOTE_MAX) {
        return res.status(400).json({ success: false, message: `Keep it to ${LITTER_NOTE_MAX} letters or fewer.` });
      }
      note = typed || null;
    }
    // Bred again already (older records): weaned on or before that breeding.
    const { rows: laterRows } = await pool.query(
      `SELECT breeding_date::text AS breeding_date FROM breedings
       WHERE sow_id = $1 AND id <> $2 AND breeding_date > $3 ORDER BY breeding_date LIMIT 1`,
      [current.sow_id, current.id, current.farrowing_date]
    );
    const next = laterRows[0]?.breeding_date ?? null;
    if (next && weanedOn > next) {
      return res.status(400).json({
        success: false,
        message: `The weaning must be on or before her next breeding (${readableDate(next)}).`,
      });
    }
    const role = caretaker ? "Caretaker" : "Owner";
    const by = buildFarrowedBy(role, req.user.uid, req.userProfile);
    const saved = await withTransaction(async (client) => {
      // A fix: undo the old record first (its Weaning plan back to planned).
      if (current.weaned_on) await reopenLitter(client, current);
      const { rows: updated } = await client.query(
        `UPDATE breedings SET weaned_on = $1::date, litter_end_reason = $3, weaned_count = $4,
           litter_taken_to = $5, litter_taken_sow_id = $6, litter_taken_sow_tag = $7, litter_end_why = $8,
           litter_end_note = $9, updated_at = now()
         WHERE id = $2 RETURNING ${SELECT_COLUMNS}`,
        [weanedOn, current.id, reason, weanedCount, takenTo, takenSowId, takenSowTag, why, note]
      );
      // Out of the farrowing pen: the pen she goes back to (optional).
      const backPen = cleanPen(req.body?.backPen);
      if (backPen) await moveBack(client, current.id, backPen, weanedOn);
      // For Undo (the caretaker's own, within 5 minutes).
      const { rows: withSnap } = await client.query(
        `UPDATE breedings SET undo_snapshot = $2 WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
        [current.id, snapshotOf("wean", req.user.uid)]
      );
      updated[0] = withSnap[0];
      // Her Weaning task (whoever has it): done — her litter ended.
      await client.query(
        `UPDATE tasks SET completed = true, completed_at = now(), completed_by = $2, updated_at = now()
         WHERE NOT completed AND vaccination_record_id IN (
           SELECT id FROM vaccination_records WHERE breeding_id = $1 AND lower(trim(name)) = 'weaning')`,
        [current.id, req.user.uid]
      );
      if (reason === "weaned") {
        // Her Weaning plan (if she has one): done that day.
        await client.query(
          `UPDATE vaccination_records
           SET completed = true, completed_date = $1::date, completed_by = $2, completed_by_uid = $3, updated_at = now()
           WHERE breeding_id = $4 AND NOT completed AND lower(trim(name)) = 'weaning'
             AND ((type = 'sow' AND timing_key = $5) OR (type = 'piglet' AND timing_key = 'd30'))`,
          [weanedOn, `${by.name} • ${role}`, req.user.uid, current.id, WEANING.timingKey]
        );
      } else {
        // Her piglets died / were moved: there was no weaning — its open plan goes.
        await client.query(
          `DELETE FROM vaccination_records
           WHERE breeding_id = $1 AND NOT completed AND lower(trim(name)) = 'weaning'
             AND ((type = 'sow' AND timing_key = $2) OR (type = 'piglet' AND timing_key = 'd30'))`,
          [current.id, WEANING.timingKey]
        );
      }
      // Her piglets' plans: kept while they're still on the farm (weaned,
      // bottle-fed); else not needed.
      const pigletReason = pigletReasonForLitterEnd({ reason, why, takenTo });
      if (pigletReason) await markNotNeeded(client, { breedingId: current.id, reason: pigletReason, type: "piglet" });
      return updated[0];
    });
    if (caretaker) {
      try {
        await notifyOwner(current.owner_id, caretaker.farm_id, "litterEndRecorded", {
          sowId: current.sow_id,
          breedingId: current.id,
          caretakerName: by.name,
          sowNumber: current.sow_number,
          reason,
          sowDied: why === "sow-died",
        });
      } catch (notifyError) {
        console.error(notifyError);
      }
    }
    res.json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to record the weaning." });
  }
};

// POST /api/breedings/:id/wean — the Owner.
const recordWeaning = (req, res) => saveLitterEnd(req, res);

// POST /api/breedings/mine/:id/wean — a Caretaker; the Owner is told (and,
// when "Sow died" was picked, asked to archive her).
const recordMyWeaning = async (req, res) => {
  const caretaker = await findMyActiveCaretaker(req.user.uid).catch(() => null);
  if (!caretaker) return res.status(404).json({ success: false, message: "Breeding not found." });
  return saveLitterEnd(req, res, caretaker);
};

module.exports = {
  undoConfirm,
  undoLost,
  undoMyConfirm,
  undoMyUnsuccessful,
  undoMyFarrowing,
  undoMyWeaning,
  markPigletsSold,
  undoPigletsSold,
  recordWeaning,
  recordMyWeaning,
  clearWeaning,
  markPregnancyLost,
  setFarrowingHandler,
  listBreedings,
  createBreeding,
  updateBreeding,
  confirmPregnancy,
  markUnsuccessful,
  undoUnsuccessful,
  confirmMyPregnancy,
  markMyUnsuccessful,
  rebreed,
  deleteBreeding,
  farrowBreeding,
  deleteFarrowingRecord,
  getMyBreedings,
  farrowMyBreeding,
  // exported for unit tests (pure functions — no database call)
  filterMyBreedings,
  isFarrowableByCaretaker,
  actualGestationDays,
  buildFarrowedBy,
  serializeBreeding,
  buildOwnerNotification,
  buildCaretakerNotification,
};
