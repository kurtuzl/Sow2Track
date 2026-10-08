// Health Assessment audit trail (health_assessment_activities) — append-only
// HISTORY of what happened to an assessment: completed / updated / undone.
// Kept separate from CURRENT STATE (the health_assessments row itself, e.g.
// its undone_at): Undo appends an 'undone' entry and never removes earlier
// ones. Shown in the existing Condition History, never a new screen.

// action_updated: an edit that changed only Action Taken.
const ACTIONS = ["completed", "updated", "action_updated", "undone"];

/** Appends one history entry. `db` is the pool or a transaction client. */
const recordHealthActivity = async (db, entry) => {
  if (!ACTIONS.includes(entry.action)) throw new Error(`Unknown health activity action: ${entry.action}`);
  await db.query(
    `INSERT INTO health_assessment_activities (
       farm_id, owner_id, sow_id, health_assessment_id, task_id, caretaker_id,
       actor_uid, actor_name, action, sow_number, risk_level
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      entry.farmId,
      entry.ownerId,
      entry.sowId ?? null,
      entry.assessmentId ?? null,
      entry.taskId ?? null,
      entry.caretakerId ?? null,
      entry.actorUid,
      entry.actorName || "",
      entry.action,
      entry.sowNumber || "",
      entry.riskLevel ?? null,
    ]
  );
};

module.exports = { ACTIONS, recordHealthActivity };
