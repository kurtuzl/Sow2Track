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
// Core model — Sow Assignment is the single responsibility rule:
//   ASSIGNED   -> isAssignedSow: the Owner assigned this sow to this
//                 Caretaker, making them responsible for monitoring its
//                 gestation and handling its farrowing. It gates EVERY
//                 sow-specific Caretaker capability below — viewing the sow,
//                 Health Assessment, Vaccination/Medication/Practice records,
//                 and recording farrowing. There is no second, separate
//                 permission (the old Owner-granted "Farrowing Permission"
//                 flag was removed — the caretakers.can_record_farrowing
//                 column is no longer read anywhere).
//   TASKS      -> isTaskVisibleToCaretaker: independent of sow assignment for
//                 any task explicitly assigned to the Caretaker.
//   MANAGEMENT -> (unchanged) Owner-only routes elsewhere; the Owner can
//                 always view/manage every sow and record any farrowing.
//
// Every predicate here is pure and operates on already-fetched rows/objects —
// no function in this module decides on its own which farm/caretaker to
// check; callers must always resolve `caretaker` from the verified Firebase
// uid via findMyActiveCaretaker below, never from a client-supplied id, and
// must always re-fetch `sow`/`task` fresh rather than trusting a cached or
// client-provided flag (stale state must never bypass assignment).

// Resolves the CALLER's own ACTIVE caretaker relationship from their verified
// Firebase uid — never from a client-supplied id. Returns null if there is no
// caretaker relationship at all, or it isn't currently "active" (pending or
// declined).
const findMyActiveCaretaker = async (uid) => {
  const { rows } = await pool.query(
    `SELECT id, farm_id, owner_id, status, can_manage_care, can_decide_pregnancy FROM caretakers WHERE caretaker_uid = $1`,
    [uid]
  );
  const row = rows[0];
  return row && row.status === "active" ? row : null;
};

// ASSIGNED — Pure: whether `caretaker` is specifically responsible for `sow`.
const isAssignedSow = (sow, caretaker) =>
  Boolean(sow) && Boolean(caretaker) && sow.assigned_to === caretaker.id;

// VIEW — Pure: a Caretaker may open a sow (and its sow-specific workflow)
// only when it is in their own farm, not archived, AND assigned to them. An
// unassigned sow — or one assigned to a different Caretaker — is not
// viewable; callers answer with the same 404 as a nonexistent id.
const canViewSow = (sow, caretaker) =>
  isAssignedSow(sow, caretaker) && sow.farm_id === caretaker.farm_id && !sow.archived;

// Pure: Health Assessment (and, reused by vaccinationRecordController,
// Vaccination/Medication/Practice) authorization — sow assignment.
const canSubmitHealthAssessment = (sow, caretaker) => isAssignedSow(sow, caretaker);

// Pure: Farrowing authorization — the sow is assigned to this caretaker AND
// the Owner handed THIS pregnancy's farrowing to them on the gestation card
// (breedings.farrowing_caretaker_id). Being assigned alone is not enough.
// Always re-derive `sow`/`caretaker`/`breeding` from a fresh server-side
// read before calling this.
const canRecordFarrowing = (sow, caretaker, breeding) =>
  isAssignedSow(sow, caretaker) &&
  Boolean(breeding) &&
  Boolean(caretaker?.id) &&
  breeding.farrowing_caretaker_id === caretaker.id;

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
  // A Health Assessment task with no assignee is the Owner's own (a recheck
  // the Owner took) — never shown to the sow's caretaker.
  if (task.action === "health_assessment") return false;
  // …and so is a Heat Check task with no assignee.
  if (task.action === "heat_check") return false;
  // …and so is ANY task the Owner made with no one assigned — "Who will do
  // it? Me" saves no assignee. Only a task a caretaker made (for a sow they
  // look after) stays shared with that sow's caretaker.
  const createdBy = task.created_by !== undefined ? task.created_by : task.createdBy;
  const ownerId = task.owner_id !== undefined ? task.owner_id : task.ownerId;
  if (!createdBy || createdBy === ownerId) return false;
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
