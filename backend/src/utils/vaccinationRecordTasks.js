// Vaccination / Medication / Practice tasks — an ordinary Owner task (tasks
// table, existing assignment/notification system) with the explicit subtype
// tasks.action = 'vaccination_record' and tasks.vaccination_record_id = the
// one planned record it's for. Both sides stay in step:
//   - completing / undoing the task completes / undoes the plan (and the
//     other way round), in the same transaction;
//   - the task's due date is the plan's date, and follows it when it moves;
//   - deleting the plan deletes the task (ON DELETE CASCADE).
// It has its own category, "Vaccination, Medication & Practice"
// ('vaccination'): choosing that category means choosing one plan, of one
// sow, and the task goes to that sow's own caretaker.

const VACCINATION_RECORD_ACTION = "vaccination_record";
const VACCINATION_CATEGORY = "vaccination";
const CATEGORY_MESSAGE =
  "A task for a planned vaccine, medicine or practice uses the Vaccination, Medication & Practice category.";

/** Pure: true for a vaccination/medication/practice task (snake_case row). */
const isVaccinationRecordTask = (row) => Boolean(row) && row.action === VACCINATION_RECORD_ACTION;

/** Pure: why `record` can't be linked to this task, or null when it can.
 *  `record` is a snake_case vaccination_records row plus `linked_task_id`
 *  (the task already linked to it, if any); `taskId` is the task being
 *  edited (null when creating). Cycle checks (current gestation/lactation
 *  only) are the caller's. */
const validateVaccinationRecordTask = ({ category, sowId, assignedTo, sowAssignedTo, record, taskId = null }) => {
  if (category !== VACCINATION_CATEGORY) return CATEGORY_MESSAGE;
  if (!record) return "Planned record not found.";
  if (!sowId || sowId !== record.sow_id) return "The plan must be for the task's related sow.";
  if (!assignedTo) return "A vaccination, medication or practice task must be assigned to a caretaker.";
  if (sowAssignedTo !== assignedTo) return "Assign the task to the caretaker responsible for that sow.";
  if (record.completed) return "This plan is already done.";
  if (!record.scheduled_date) return "This plan has no date yet — it gets one when the sow farrows.";
  if (record.linked_task_id && record.linked_task_id !== taskId) return "This plan already has a task.";
  return null;
};

/** Pure: why an edit to a plan's task isn't allowed, or null. The plan fixes
 *  its sow, category and due date (change the plan's date on the Health page
 *  instead); it can only be reassigned to that sow's own caretaker, and it
 *  can't be turned into another kind of task. */
const vaccinationRecordTaskEditError = (body, current, sowCaretaker) => {
  if (body.action !== undefined && body.action !== VACCINATION_RECORD_ACTION) {
    return "This task is for a planned vaccine, medication or practice — delete it and create a new task instead.";
  }
  if (body.vaccinationRecordId !== undefined && body.vaccinationRecordId !== current.vaccination_record_id) {
    return "A task's plan can't be changed — delete it and create a new task instead.";
  }
  if (body.category !== undefined && body.category !== VACCINATION_CATEGORY) return CATEGORY_MESSAGE;
  if (body.sowId !== undefined && body.sowId !== current.sow_id) {
    return "A vaccination, medication or practice task stays on its plan's sow.";
  }
  if (body.dueDate !== undefined && body.dueDate !== current.due_date) {
    return "The due date follows the plan — change the plan's date on the Health page.";
  }
  if (body.assignedTo !== undefined && body.assignedTo !== current.assigned_to) {
    if (!body.assignedTo) return "A vaccination, medication or practice task must be assigned to a caretaker.";
    if (body.assignedTo !== sowCaretaker) return "Assign the task to the caretaker responsible for that sow.";
  }
  return null;
};

const RECORD_COLUMNS =`vr.id, vr.farm_id, vr.owner_id, vr.sow_id, vr.breeding_id, vr.type, vr.name,
  vr.category, vr.timing_key, vr.scheduled_date::text AS scheduled_date, vr.completed,
  vr.completed_date::text AS completed_date,
  (SELECT t.id FROM tasks t WHERE t.vaccination_record_id = vr.id LIMIT 1) AS linked_task_id`;

/** A record row (with `linked_task_id`) by id, or null. */
const loadLinkableRecord = async (exec, id) => {
  if (!id || typeof id !== "string") return null;
  const result = await exec.query(`SELECT ${RECORD_COLUMNS} FROM vaccination_records vr WHERE vr.id = $1`, [id]);
  return result?.rows?.[0] ?? null;
};

/** Pure: the small plan summary sent with a task. */
const summarizeRecord = (row) =>
  row
    ? {
        id: row.id,
        name: row.name,
        category: row.category,
        type: row.type,
        timingKey: row.timing_key ?? null,
        scheduledDate: row.scheduled_date ?? null,
        completed: Boolean(row.completed),
        completedDate: row.completed_date ?? null,
      }
    : null;

const TASK_RETURNING = `id, farm_id, owner_id, sow_id, assigned_to, title`;

/** The plan was marked done: its open task is done too. `completedByUid` is
 *  the caretaker's own uid, or null when the Owner did it (same meaning as
 *  tasks.completed_by everywhere else). Returns the task row, if any. */
const completeLinkedTask = async (exec, recordId, completedByUid, notes = null) => {
  const result = await exec.query(
    `UPDATE tasks SET completed = true, completed_at = now(), completed_by = $2,
       completion_notes = COALESCE($3, completion_notes), updated_at = now()
     WHERE vaccination_record_id = $1 AND NOT completed RETURNING ${TASK_RETURNING}`,
    [recordId, completedByUid ?? null, notes]
  );
  return result?.rows?.[0] ?? null;
};

/** The plan was undone: its task is open again. Returns the task row, if any. */
const reopenLinkedTask = async (exec, recordId) => {
  const result = await exec.query(
    `UPDATE tasks SET completed = false, completed_at = NULL, completion_notes = NULL, completed_by = NULL,
       updated_at = now()
     WHERE vaccination_record_id = $1 AND completed RETURNING ${TASK_RETURNING}`,
    [recordId]
  );
  return result?.rows?.[0] ?? null;
};

/** The task linked to a plan (any state), or null. */
const findLinkedTask = async (exec, recordId) => {
  const result = await exec.query(
    `SELECT ${TASK_RETURNING}, completed FROM tasks WHERE vaccination_record_id = $1 LIMIT 1`,
    [recordId]
  );
  return result?.rows?.[0] ?? null;
};

/** Linked tasks follow their plans' dates — for one plan (`recordId`) or for
 *  every plan of a breeding cycle (`breedingId`). An undated plan (waiting for
 *  farrowing again) leaves its task's date alone. */
const syncLinkedTaskDueDates = async (exec, { recordId = null, breedingId = null }) => {
  if (!recordId && !breedingId) return;
  await exec.query(
    `UPDATE tasks t SET due_date = vr.scheduled_date, updated_at = now()
     FROM vaccination_records vr
     WHERE t.vaccination_record_id = vr.id
       AND ${recordId ? "vr.id = $1" : "vr.breeding_id = $1"}
       AND vr.scheduled_date IS NOT NULL AND t.due_date <> vr.scheduled_date`,
    [recordId || breedingId]
  );
};

module.exports = {
  VACCINATION_RECORD_ACTION,
  VACCINATION_CATEGORY,
  isVaccinationRecordTask,
  validateVaccinationRecordTask,
  vaccinationRecordTaskEditError,
  loadLinkableRecord,
  summarizeRecord,
  completeLinkedTask,
  reopenLinkedTask,
  findLinkedTask,
  syncLinkedTaskDueDates,
};
