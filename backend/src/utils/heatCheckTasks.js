// Heat Check Tasks — an ordinary task (tasks table, existing assignment /
// notification system) with the subtype tasks.action = 'heat_check' and the
// 'heat-check' category. Like a Health Assessment task, it is never ticked
// done: recording a heat check for its sow completes it (by whoever recorded
// it), removing that check reopens it, and undoing the task removes the
// check. Only for a sow waiting for her pregnancy check.
// One per heat check: the 1st (Day 18–24) and the 2nd (Day 38–45) can each
// have their own task — its round is its due day (Day 38 on = the 2nd).

const { pool } = require("../config/postgres");
const { manilaToday } = require("./gestation");

const HEAT_CHECK_ACTION = "heat_check";
const HEAT_CHECK_CATEGORY = "heat-check";
const NOT_WAITING_MESSAGE = "This sow isn't waiting for a pregnancy check.";

/** Pure: true for a Heat Check task row (snake_case tasks row). */
const isHeatCheckTask = (row) => Boolean(row) && row.action === HEAT_CHECK_ACTION;

/** Pure: the shape a Heat Check task must have — Heat Check category and a
 *  related sow; given to any active caretaker of the farm (the controller
 *  checks that), or nobody (the Owner's own). Returns an error message or null. */
const validateHeatCheckTask = ({ category, sowId }) => {
  if (category !== HEAT_CHECK_CATEGORY) return "A Heat Check task must use the Heat Check category.";
  if (!sowId) return "A Heat Check task needs a related sow.";
  return null;
};

/** The sow's breeding that is waiting for its pregnancy check (bred, not
 *  confirmed or unsuccessful, breeding date reached), or null. */
const waitingBreedingOf = async (sowId, today = manilaToday(), exec = pool) => {
  if (!sowId) return null;
  const { rows } = await exec.query(
    `SELECT id, breeding_date::text AS breeding_date FROM breedings
     WHERE sow_id = $1 AND NOT completed AND pregnancy_status = 'pending' AND breeding_date <= $2
     LIMIT 1`,
    [sowId, today]
  );
  return rows[0] ?? null;
};

const DUPLICATE_MESSAGE = "This sow already has a task for this heat check.";

/** Day 38 on is the 2nd heat check (same as utils/pregnancyCheck.js). */
const SECOND_ROUND_FROM_DAY = 38;

/** SQL: a task's round (1 / 2) from its due date and the breeding date. */
const roundSql = (due, bred) => `(CASE WHEN (${due} - ${bred}::date) >= ${SECOND_ROUND_FROM_DAY} THEN 2 ELSE 1 END)`;

/** Pure: the round of a task due on `dueDate` for a sow bred on `breedingDate`. */
const roundOfDue = (breedingDate, dueDate) => {
  const days = Math.round((Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${breedingDate}T00:00:00Z`)) / 86400000);
  return days >= SECOND_ROUND_FROM_DAY ? 2 : 1;
};

/** The sow's open Heat Check task for that round, or null (`round` and
 *  `breedingDate` left out: any of hers). */
const openHeatCheckTaskOf = async (sowId, exec = pool, { round, breedingDate } = {}) => {
  if (!sowId) return null;
  const byRound = round && breedingDate;
  const { rows } = await exec.query(
    `SELECT id FROM tasks WHERE sow_id = $1 AND action = 'heat_check' AND NOT completed
       ${byRound ? `AND ${roundSql("due_date", "$2")} = $3` : ""}
     LIMIT 1`,
    byRound ? [sowId, breedingDate, round] : [sowId]
  );
  return rows[0] ?? null;
};

/** Every open Heat Check task on the farm (for the forms and cards): who,
 *  when and which heat check — earliest first, so a sow's first one is the
 *  heat check she's on. `caretakerId`: only the ones given to that caretaker. */
const listOpenHeatCheckTasks = async (farmId, caretakerId = null, exec = pool) => {
  const { rows } = await exec.query(
    `SELECT t.id, t.sow_id, t.assigned_to, t.due_date::text AS due_date, t.due_time, c.email AS caretaker_email, u.display_name,
       CASE WHEN b.breeding_date IS NULL THEN 1 ELSE ${roundSql("t.due_date", "b.breeding_date")} END AS round
     FROM tasks t
     LEFT JOIN caretakers c ON c.id = t.assigned_to
     LEFT JOIN users u ON u.uid = c.caretaker_uid
     LEFT JOIN LATERAL (
       SELECT breeding_date FROM breedings
       WHERE sow_id = t.sow_id AND NOT completed AND pregnancy_status = 'pending'
       ORDER BY breeding_date DESC LIMIT 1
     ) b ON true
     WHERE t.farm_id = $1 AND t.action = 'heat_check' AND NOT t.completed
       AND ($2::text IS NULL OR t.assigned_to = $2)
     ORDER BY t.due_date, t.due_time NULLS LAST`,
    [farmId, caretakerId]
  );
  return rows.map((r) => ({
    taskId: r.id,
    sowId: r.sow_id,
    assignedTo: r.assigned_to ?? null,
    assigneeName: r.assigned_to ? r.display_name || r.caretaker_email || "" : null,
    dueDate: r.due_date,
    dueTime: r.due_time ?? null,
    round: Number(r.round) === 2 ? 2 : 1,
  }));
};

/** Completes the sow's open Heat Check task for this heat check (and an
 *  earlier one still open) — a check was recorded. `round` + `breedingDate`
 *  left out: all of hers. `completedBy`: the caretaker's uid, or null for
 *  the Owner (the tasks convention). Returns the completed tasks. */
const completeHeatCheckTasks = async (exec, { farmId, sowId, completedBy, round, breedingDate }) => {
  const byRound = round && breedingDate;
  const { rows } = await exec.query(
    `UPDATE tasks SET completed = true, completed_at = now(), completed_by = $3, updated_at = now()
     WHERE farm_id = $1 AND sow_id = $2 AND action = 'heat_check' AND NOT completed
       ${byRound ? `AND ${roundSql("due_date", "$4")} <= $5` : ""}
     RETURNING id, assigned_to, title, sow_id, category, action`,
    byRound ? [farmId, sowId, completedBy, breedingDate, round] : [farmId, sowId, completedBy]
  );
  return rows;
};

/** Heat seen: her later heat check's task isn't needed — removed. Returns
 *  the removed tasks (to tell their caretaker). */
const removeLaterHeatCheckTasks = async (exec, { farmId, sowId, round, breedingDate }) => {
  const { rows } = await exec.query(
    `DELETE FROM tasks
     WHERE farm_id = $1 AND sow_id = $2 AND action = 'heat_check' AND NOT completed
       AND ${roundSql("due_date", "$3")} > $4
     RETURNING id, assigned_to, title, sow_id, category, action, farm_id`,
    [farmId, sowId, breedingDate, round]
  );
  return rows;
};

/** Reopens the Heat Check task a removed check had completed. */
const reopenHeatCheckTask = async (exec, taskId) => {
  if (!taskId) return;
  await exec.query(
    `UPDATE tasks SET completed = false, completed_at = NULL, completion_notes = NULL, completed_by = NULL,
       updated_at = now()
     WHERE id = $1 AND action = 'heat_check' AND completed`,
    [taskId]
  );
};

/** Undoing a Heat Check task removes the check that completed it. */
const removeTaskChecks = async (exec, taskId) => {
  await exec.query(`DELETE FROM pregnancy_checks WHERE task_id = $1`, [taskId]);
};

module.exports = {
  HEAT_CHECK_ACTION,
  HEAT_CHECK_CATEGORY,
  NOT_WAITING_MESSAGE,
  DUPLICATE_MESSAGE,
  openHeatCheckTaskOf,
  roundOfDue,
  listOpenHeatCheckTasks,
  removeLaterHeatCheckTasks,
  isHeatCheckTask,
  validateHeatCheckTask,
  waitingBreedingOf,
  completeHeatCheckTasks,
  reopenHeatCheckTask,
  removeTaskChecks,
};
