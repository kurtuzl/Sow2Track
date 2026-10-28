// Ending a pregnancy early — the Owner marks a confirmed pregnancy lost
// (returned to heat / aborted / other), or archives a sow (died, sold) while
// she is pregnant or waiting for her check. On a real farm both happen; the
// breeding is kept as history (not deleted), so failures stay visible.
//
// Effect: the breeding becomes "unsuccessful" (it then shows under Needs
// Rebreeding, where she can be rebred as usual), the loss is kept on its
// latest attempt ({ lostDate, lostReason }), its open plans become "Not
// needed" (kept; their caretaker tasks go), and a farrowing hand-over
// ends. Care already marked done stays. Reminders stop on their own: they
// only run for pending / confirmed pregnancies.

const { withLastAttempt } = require("./gestation");
const { markNotNeeded } = require("./careNotNeeded");

// How a confirmed pregnancy is found to have failed (RRL 3.2.7 [51][52]; abortion [12]): she returns
// to heat (estrus), aborts, a scan (ultrasound) shows she's not pregnant, or
// she doesn't farrow by her due date — else "other", with a written note.
const LOST_REASONS = ["returned-to-heat", "aborted", "negative-scan", "not-farrowed", "other"];
/** "other" needs a short note of what happened (never just "Other"). */
const LOST_NOTE_MAX = 200;
/** Set by the system when the sow is archived (not a choice in the form). */
const ARCHIVED_REASON = "sow-archived";

/** Pure: the attempts with the latest one marked unsuccessful + the loss. */
const attemptsWithLoss = (attempts, lostDate, lostReason, lostNote) => {
  const list = withLastAttempt(attempts, "unsuccessful");
  if (list.length > 0) {
    Object.assign(list[list.length - 1], { lostDate, lostReason }, lostNote ? { lostNote } : {});
  }
  return list;
};

/**
 * Ends `breeding` (a row with id / breeding_attempts) early. `decidedBy` is
 * { uid, name, role }. Run inside a transaction. Returns the updated row
 * (`returning` columns).
 */
const endPregnancy = async (exec, breeding, { lostDate, lostReason, lostNote, decidedBy }, returning = "*") => {
  const { rows } = await exec.query(
    `UPDATE breedings SET pregnancy_status = 'unsuccessful', breeding_attempts = $1,
       farrowing_caretaker_id = NULL, pregnancy_decided_by_uid = $2, pregnancy_decided_by_name = $3,
       pregnancy_decided_by_role = $4, pregnancy_decided_at = now(), updated_at = now()
     WHERE id = $5 RETURNING ${returning}`,
    [
      JSON.stringify(attemptsWithLoss(breeding.breeding_attempts, lostDate, lostReason, lostNote)),
      decidedBy.uid,
      decidedBy.name,
      decidedBy.role,
      breeding.id,
    ]
  );
  // Kept as "Not needed" (her history still shows what was planned).
  await markNotNeeded(exec, {
    breedingId: breeding.id,
    reason: lostReason === ARCHIVED_REASON ? "sow-archived" : "pregnancy-lost",
  });
  return rows[0];
};

module.exports = { LOST_REASONS, LOST_NOTE_MAX, ARCHIVED_REASON, attemptsWithLoss, endPregnancy };
