// Plans "Not needed" — a plan that was never done and can't be any more
// (pregnancy lost, sow died, piglets sold…) is kept with why, never deleted:
// her history still shows what was planned ("N plans not needed"). Undoing
// what caused it (fixing the litter record, restoring the sow, born alive
// fixed from 0) brings the plans back. Their open caretaker tasks are set
// aside (kept whole) and come back with them.

const { setAsideTasks, bringBackTasks } = require("./setAside");

const NOT_NEEDED_REASONS = [
  "pregnancy-lost",
  "sow-archived",
  "sow-died",
  "piglets-sold",
  "piglets-gone",
  "piglets-died",
  "no-piglets",
  "foster-litter",
];
/** Why her piglets' plans aren't needed (set at her litter's end). */
const PIGLET_REASONS = ["piglets-sold", "piglets-gone", "piglets-died", "no-piglets", "foster-litter"];

/** SQL: a plan (alias) still to do — not done, and still needed. */
const OPEN_PLAN_SQL = (v = "v") => `(NOT ${v}.completed AND ${v}.not_needed_reason IS NULL)`;

/**
 * Marks `breedingId`'s plans not done yet as not needed (`type`: 'sow' /
 * 'piglet', or every plan when omitted). Their open caretaker tasks are set
 * aside (they come back with the plans).
 * Returns how many plans.
 */
const markNotNeeded = async (exec, { breedingId, reason, type = null }) => {
  if (!NOT_NEEDED_REASONS.includes(reason)) throw new Error(`Unknown not-needed reason: ${reason}`);
  const result = await exec.query(
    `UPDATE vaccination_records SET not_needed_reason = $2, updated_at = now()
     WHERE breeding_id = $1 AND NOT completed AND not_needed_reason IS NULL
       AND ($3::text IS NULL OR type = $3)
     RETURNING id`,
    [breedingId, reason, type]
  );
  const rows = result?.rows ?? [];
  if (rows.length > 0) {
    await setAsideTasks(exec, reason, `vaccination_record_id = ANY($2::text[])`, [rows.map((r) => r.id)]);
  }
  return rows.length;
};

/** Brings back `breedingId`'s plans not needed for one of `reasons` — and
 *  their tasks set aside with them. */
const restoreNotNeeded = async (exec, { breedingId, reasons, type = null }) => {
  const result = await exec.query(
    `UPDATE vaccination_records SET not_needed_reason = NULL, updated_at = now()
     WHERE breeding_id = $1 AND not_needed_reason = ANY($2::text[])
       AND ($3::text IS NULL OR type = $3)
     RETURNING id`,
    [breedingId, reasons, type]
  );
  const ids = (result?.rows ?? []).map((r) => r.id);
  if (ids.length > 0) await bringBackTasks(exec, `s.vaccination_record_id = ANY($1::text[])`, [ids]);
  return result?.rowCount ?? ids.length;
};

/**
 * Her litter ended: are her piglets' plans still needed? Kept while the
 * piglets are still on the farm (weaned, bottle-fed — or, on older records,
 * given to another sow); else why not.
 */
const pigletReasonForLitterEnd = ({ reason, why = null, takenTo = null }) => {
  if (reason === "weaned") return null;
  if (reason === "died") return "piglets-died";
  const to = reason === "gone" ? why : takenTo;
  if (to === "bottle" || to === "to-sow" || to === "sow") return null;
  if (to === "sold") return "piglets-sold";
  return "piglets-gone";
};

module.exports = {
  NOT_NEEDED_REASONS,
  PIGLET_REASONS,
  OPEN_PLAN_SQL,
  markNotNeeded,
  restoreNotNeeded,
  pigletReasonForLitterEnd,
};
