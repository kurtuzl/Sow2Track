// Heat Check Tasks — an ordinary task (tasks table, existing assignment /
// notification system) with the subtype tasks.action = 'heat_check' and the
// 'heat-check' category. Like a Health Assessment task, it is never ticked
// done: recording a heat check for its sow completes it (by whoever recorded
// it), removing that check reopens it, and undoing the task removes the
// check. Only for a sow waiting for her pregnancy check.

const { pool } = require("../config/postgres");
const { manilaToday } = require("./gestation");

const HEAT_CHECK_ACTION = "heat_check";
const HEAT_CHECK_CATEGORY = "heat-check";
const NOT_WAITING_MESSAGE = "This sow isn't waiting for a pregnancy check.";

/** Pure: true for a Heat Check task row (snake_case tasks row). */
const isHeatCheckTask = (row) => Boolean(row) && row.action === HEAT_CHECK_ACTION;

/** Pure: the shape a Heat Check task must have — Heat Check category, a
 *  related sow, and either the sow's own caretaker or nobody (the Owner's
 *  own). Returns an error message or null. */
const validateHeatCheckTask = ({ category, sowId, assignedTo, sowAssignedTo }) => {
  if (category !== HEAT_CHECK_CATEGORY) return "A Heat Check task must use the Heat Check category.";
  if (!sowId) return "A Heat Check task needs a related sow.";
  if (assignedTo && sowAssignedTo !== assignedTo) {
    return "Assign the Heat Check task to the caretaker responsible for that sow.";
  }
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

const DUPLICATE_MESSAGE = "This sow already has a heat check task.";

/** The sow's open Heat Check task (one per sow), or null. */
const openHeatCheckTaskOf = async (sowId, exec = pool) => {
  if (!sowId) return null;
  const { rows } = await exec.query(
    `SELECT id FROM tasks WHERE sow_id = $1 AND action = 'heat_check' AND NOT completed LIMIT 1`,
    [sowId]
  );
  return rows[0] ?? null;
};

/** Every open Heat Check task on the farm (for the forms and cards): who
 *  and when. `caretakerId`: only the ones on that caretaker's sows. */
const listOpenHeatCheckTasks = async (farmId, caretakerId = null, exec = pool) => {
  const { rows } = await exec.query(
    `SELECT t.id, t.sow_id, t.assigned_to, t.due_date::text AS due_date, t.due_time, c.email AS caretaker_email, u.display_name
     FROM tasks t
     LEFT JOIN caretakers c ON c.id = t.assigned_to
     LEFT JOIN users u ON u.uid = c.caretaker_uid
     WHERE t.farm_id = $1 AND t.action = 'heat_check' AND NOT t.completed
       AND ($2::text IS NULL OR t.sow_id IN (SELECT id FROM sows WHERE farm_id = $1 AND assigned_to = $2 AND NOT archived))`,
    [farmId, caretakerId]
  );
  return rows.map((r) => ({
    taskId: r.id,
    sowId: r.sow_id,
    assignedTo: r.assigned_to ?? null,
    assigneeName: r.assigned_to ? r.display_name || r.caretaker_email || "" : null,
    dueDate: r.due_date,
    dueTime: r.due_time ?? null,
  }));
};

/** Completes every open Heat Check task of this sow — a check was recorded.
 *  `completedBy`: the caretaker's uid, or null for the Owner (the tasks
 *  convention). Returns the completed task ids. */
const completeHeatCheckTasks = async (exec, { farmId, sowId, completedBy }) => {
  const { rows } = await exec.query(
    `UPDATE tasks SET completed = true, completed_at = now(), completed_by = $3, updated_at = now()
     WHERE farm_id = $1 AND sow_id = $2 AND action = 'heat_check' AND NOT completed
     RETURNING id, assigned_to, title, sow_id`,
    [farmId, sowId, completedBy]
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
  listOpenHeatCheckTasks,
  isHeatCheckTask,
  validateHeatCheckTask,
  waitingBreedingOf,
  completeHeatCheckTasks,
  reopenHeatCheckTask,
  removeTaskChecks,
};
