const { pool } = require("../config/postgres");

// ── Shared Caretaker access/authorization module ───────────────────────────
//
// Phase 1 of the Caretaker Access redesign. Centralizes the Caretaker
// authorization predicates that were previously duplicated near-verbatim
// across sowController.js, breedingController.js, healthAssessmentController.js,
// taskController.js, and notificationController.js — this is now the one
// authoritative definition of each, imported everywhere instead of
// re-implemented. See the audit/design report for the full rationale.
//
// Core model (deliberately kept as four separate concepts, never conflated):
//   VIEW             -> canViewSow        : farm membership alone, no assignment needed.
//   ASSIGNED         -> isAssignedSow     : "responsible for" this specific sow.
//   ACTION PERMISSION -> canRecordFarrowing: an Owner-granted capability, checked
//                        IN ADDITION to assignment, never instead of it.
//   MANAGEMENT       -> (unchanged) Owner-only routes elsewhere; nothing here
//                        grants any mutation capability to a Caretaker.
//
// Every predicate here is pure and operates on already-fetched rows/objects —
// no function in this module decides on its own which farm/caretaker to
// check; callers must always resolve `caretaker` from the verified Firebase
// uid via findMyActiveCaretaker below, never from a client-supplied id, and
// must always re-fetch `sow`/`task` fresh rather than trusting a cached or
// client-provided permission flag (stale state must never bypass assignment
// or Farrowing permission — see the audit's Security Risks section).

// Resolves the CALLER's own ACTIVE caretaker relationship from their verified
// Firebase uid — never from a client-supplied id. Returns null if there is no
// caretaker relationship at all, or it isn't currently "active" (pending or
// declined). Includes can_record_farrowing so every call site already has the
// permission flag without a second query.
const findMyActiveCaretaker = async (uid) => {
  const { rows } = await pool.query(
    `SELECT id, farm_id, owner_id, status, can_record_farrowing FROM caretakers WHERE caretaker_uid = $1`,
    [uid]
  );
  const row = rows[0];
  return row && row.status === "active" ? row : null;
};

// VIEW — Pure: a sow is visible to `caretaker` when it belongs to the same
// farm and is not archived. Deliberately does NOT require sow.assigned_to to
// equal caretaker.id — farm membership alone grants VIEW. This is the one
// rule this whole module exists to introduce: sow assignment must never be
// the gate for visibility.
const canViewSow = (sow, caretaker) =>
  Boolean(sow) && Boolean(caretaker) && sow.farm_id === caretaker.farm_id && !sow.archived;

// ASSIGNED — Pure: whether `caretaker` is specifically responsible for `sow`.
const isAssignedSow = (sow, caretaker) =>
  Boolean(sow) && Boolean(caretaker) && sow.assigned_to === caretaker.id;

// ASSIGNED only — Pure: Health Assessment authorization. Assignment alone is
// sufficient (matches the existing, already-correct behavior from before this
// redesign) — explicitly NOT gated by any additional permission, unlike
// farrowing below.
const canSubmitHealthAssessment = (sow, caretaker) => isAssignedSow(sow, caretaker);

// ASSIGNED + ACTION PERMISSION — Pure: Farrowing authorization. Requires BOTH
// current assignment AND the Owner-granted can_record_farrowing flag. Always
// re-derive `sow`/`caretaker` from a fresh server-side read before calling
// this — never trust a client-supplied permission flag.
const canRecordFarrowing = (sow, caretaker) =>
  isAssignedSow(sow, caretaker) && Boolean(caretaker) && caretaker.can_record_farrowing === true;

// TASK VISIBILITY — Pure: a task is visible to `caretaker` when it is
// explicitly assigned to them, OR it has NO explicit assignee at all AND its
// linked sow is assigned to them. An explicitly-assigned task must NEVER
// become visible to someone else merely because its sow belongs to them —
// this is the fix for the task-visibility OR bug (the old rule was
// `assignedTo === me OR sowIsMine`, which let a sow's assignee see a task the
// Owner explicitly assigned to a different Caretaker).
//
// `task` may be either a raw PostgreSQL row (`assigned_to`/`sow_id`,
// taskController.js's convention) or a normalized plain object
// (`assignedTo`/`sowId`, notificationController.js's convention) — both of
// this module's callers are supported without forcing either controller to
// change its existing row-shape convention. `sowIsMine` is a plain boolean
// the caller resolves however is cheapest for that call site (a single row
// fetch, or membership in a precomputed Set of assigned sow ids).
const isTaskVisibleToCaretaker = (task, caretaker, sowIsMine) => {
  if (!task || !caretaker) return false;
  const assignedTo = task.assigned_to !== undefined ? task.assigned_to : task.assignedTo;
  const sowId = task.sow_id !== undefined ? task.sow_id : task.sowId;
  if (assignedTo === caretaker.id) return true;
  if (assignedTo) return false;
  return Boolean(sowId) && Boolean(sowIsMine);
};

module.exports = {
  findMyActiveCaretaker,
  canViewSow,
  isAssignedSow,
  canSubmitHealthAssessment,
  canRecordFarrowing,
  isTaskVisibleToCaretaker,
};
