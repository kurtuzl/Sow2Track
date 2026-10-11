-- ============================================================================
-- 2026-10-11 — Vaccination / Medication / Practice tasks
-- (Task ↔ vaccination_records integration)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change (every task query selects the new column).
-- Idempotent: safe to re-run.
--
-- The Owner links one planned vaccine / medication / practice record of a sow
-- to a Health Monitoring task assigned to that sow's caretaker:
--   1. tasks.vaccination_record_id — the linked plan. ON DELETE CASCADE:
--      deleting the plan deletes its task (the app asks first).
--   2. tasks.action also allows 'vaccination_record' — the explicit subtype.
--      A 'vaccination_record' task always has a linked plan, and only such a
--      task has one.
--   3. One task per plan (partial unique index).
-- Completing / undoing the task completes / undoes the plan in the same
-- transaction, and the other way round; the task's due date follows the
-- plan's date.
-- ============================================================================

BEGIN;

-- 1. The linked plan.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS vaccination_record_id TEXT
  REFERENCES vaccination_records(id) ON DELETE CASCADE;

-- 2. Task subtype.
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS chk_tasks_action;
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_action
  CHECK (action IS NULL OR action IN ('health_assessment', 'vaccination_record'));

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS chk_tasks_vaccination_record_link;
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_vaccination_record_link CHECK (
  (action = 'vaccination_record' AND vaccination_record_id IS NOT NULL)
  OR (action IS DISTINCT FROM 'vaccination_record' AND vaccination_record_id IS NULL)
);

-- 3. One task per plan.
CREATE UNIQUE INDEX IF NOT EXISTS uq_tasks_vaccination_record
  ON tasks(vaccination_record_id) WHERE vaccination_record_id IS NOT NULL;

COMMIT;
