// Tasks set aside, never lost — when her plans aren't needed any more or she
// is archived, her open tasks leave the lists but are kept whole
// (set_aside_tasks), so taking the cause back (Undo, Remove (mistake),
// Restore) puts them back as they were. See
// scripts/migrations/2026-10-30-undo-mistakes.sql.

/**
 * Moves the open tasks matching `where` (SQL on `tasks`, with `params`
 * starting at $2) to set_aside_tasks, kept with `reason`. Returns how many.
 */
const setAsideTasks = async (exec, reason, where, params) => {
  const result = await exec.query(
    `WITH gone AS (DELETE FROM tasks WHERE NOT completed AND (${where}) RETURNING *)
     INSERT INTO set_aside_tasks (task_id, farm_id, sow_id, vaccination_record_id, reason, task)
     SELECT g.id, g.farm_id, g.sow_id, g.vaccination_record_id, $1, to_jsonb(g) FROM gone g
     ON CONFLICT (task_id) DO UPDATE SET task = EXCLUDED.task, reason = EXCLUDED.reason, set_aside_at = now()`,
    [reason, ...params]
  );
  return result?.rowCount ?? 0;
};

/**
 * Puts back the set-aside tasks matching `where` (SQL on set_aside_tasks
 * aliased `s`, with `params` from $1). A caretaker no longer on the farm
 * isn't given it back (it goes to the Owner). Returns how many.
 */
const bringBackTasks = async (exec, where, params) => {
  const result = await exec.query(
    `WITH back AS (DELETE FROM set_aside_tasks s WHERE ${where} RETURNING s.task)
     INSERT INTO tasks
     SELECT (jsonb_populate_record(NULL::tasks,
       b.task || jsonb_build_object('assigned_to',
         CASE WHEN EXISTS (SELECT 1 FROM caretakers c WHERE c.id = b.task->>'assigned_to')
              THEN b.task->'assigned_to' ELSE 'null'::jsonb END))).*
     FROM back b
     ON CONFLICT (id) DO NOTHING`,
    params
  );
  return result?.rowCount ?? 0;
};

/** A "Removed / Restored by …" note for her history (corrections column). */
const correctionNote = (what, actor) =>
  JSON.stringify([{ what, by: actor.name, role: actor.role, at: new Date().toISOString() }]);

module.exports = { setAsideTasks, bringBackTasks, correctionNote };
