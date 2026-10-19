const { pool } = require("../config/postgres");


// ── Shared Caretaker access/authorization module ───────────────────────────
//
// The one authoritative definition of what a Caretaker may see and do —
// imported by every controller instead of re-implemented.
//
// Core model (2026-10-18 — no more sow assignment): every active Caretaker
// works on the WHOLE farm. The Owner gives work per job, picking any
// caretaker (a task, a planned vaccine / medicine / practice as a task, a
// Heat Check, a Health Assessment, a pregnancy's farrowing).
//   FARM       -> isFarmSow: a non-archived sow of the caretaker's own farm.
//                 Gates viewing the sow and every observation a caretaker can
//                 record without a task: Health Assessment (+ recheck), Heat
//                 Check, marking planned care done / recording care given.
//   FARROWING  -> canRecordFarrowing: only the caretaker the Owner picked to
//                 farrow this pregnancy (breedings.farrowing_caretaker_id) —
//                 that's the point of giving it (the Owner may be away).
//   TASKS      -> isTaskVisibleToCaretaker: the tasks given to them (a
//                 caretaker's own tasks are saved under their name too).
//   MANAGEMENT -> Owner-only routes elsewhere; the Owner can always view and
//                 manage every sow and record any farrowing.
// The old sows.assigned_to column is kept (nothing deleted) but no longer
// read for access.
//
// Every predicate here is pure and operates on already-fetched rows — callers
// must resolve `caretaker` from the verified Firebase uid via
// findMyActiveCaretaker, never from a client-supplied id, and re-fetch rows
// fresh.

// Resolves the CALLER's own ACTIVE caretaker relationship from their verified
// Firebase uid — never from a client-supplied id. Returns null if there is no
// caretaker relationship at all, or it isn't currently "active" (pending or
// declined).
const findMyActiveCaretaker = async (uid) => {
  const { rows } = await pool.query(
    `SELECT id, farm_id, owner_id, status, caretaker_uid, can_manage_care, can_decide_pregnancy
     FROM caretakers WHERE caretaker_uid = $1`,
    [uid]
  );
  const row = rows[0];
  return row && row.status === "active" ? row : null;
};

// FARM — Pure: a non-archived sow of the caretaker's own farm. The row must
// carry farm_id (and archived); an unknown sow, another farm's or an archived
// one is false — callers answer with the same 404 as a nonexistent id.
const isFarmSow = (sow, caretaker) =>
  Boolean(sow) && Boolean(caretaker) && sow.farm_id === caretaker.farm_id && !sow.archived;

// Kept under its old name for existing callers: "may work on this sow" is now
// "a sow of their farm".
const isAssignedSow = isFarmSow;

// VIEW — Pure: a Caretaker may open any non-archived sow of their farm.
const canViewSow = isFarmSow;

// Pure: Health Assessment (and, reused by vaccinationRecordController,
// Vaccination/Medication/Practice) — any sow of their farm.
const canSubmitHealthAssessment = isFarmSow;

// Pure: Farrowing — a sow of their farm, AND the Owner gave THIS caretaker
// this pregnancy to farrow. `today` is kept for existing callers.
// eslint-disable-next-line no-unused-vars
const canRecordFarrowing = (sow, caretaker, breeding, today) =>
  isFarmSow(sow, caretaker) &&
  Boolean(breeding) &&
  Boolean(caretaker?.id) &&
  breeding.farrowing_caretaker_id === caretaker.id;

// TASK VISIBILITY — Pure: a task is visible to `caretaker` when it is given
// to them. (Their own tasks are saved with them as the assignee; an
// unassigned task is the Owner's.) `task` may be a raw row (`assigned_to`) or
// a normalized object (`assignedTo`). The third argument is ignored (kept for
// existing callers).
const isTaskVisibleToCaretaker = (task, caretaker) => {
  if (!task || !caretaker) return false;
  const assignedTo = task.assigned_to !== undefined ? task.assigned_to : task.assignedTo;
  return Boolean(assignedTo) && assignedTo === caretaker.id;
};

module.exports = {
  findMyActiveCaretaker,
  isFarmSow,
  canViewSow,
  isAssignedSow,
  canSubmitHealthAssessment,
  canRecordFarrowing,
  isTaskVisibleToCaretaker,
};
