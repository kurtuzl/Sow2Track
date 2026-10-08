-- ============================================================================
-- 2026-10-08 — Health Assessment Tasks (Task ↔ Health Assessment integration)
-- ============================================================================
-- Applied directly against the live Neon database (same as every
-- post-initial-migration change; neon-schema.sql is kept in sync).
-- Idempotent: safe to re-run.
--
-- The Owner's existing Task is the request — no separate request system:
--   1. tasks.action             — explicit subtype. 'health_assessment' marks a
--      Health Monitoring task whose completion IS a Health Risk Assessment of
--      its related sow. NULL = an ordinary task (every existing task; other
--      Health Monitoring tasks are unaffected).
--   2. health_assessments.task_id — the task an assessment completed. A
--      re-completion after Undo creates a NEW assessment linked to the same
--      task; the undone one keeps its link (history survives).
--   3. health_assessments.undone_* — Undo is current-state only: the row is
--      flagged, never deleted. (These columns already exist on the live
--      database from an earlier, superseded migration; IF NOT EXISTS keeps
--      this file correct for a fresh database too.)
--   4. health_assessment_activities (+ task_id) — append-only audit trail of
--      completed / updated / undone actions. Also already exists live (same
--      superseded migration, unused until now); CREATE IF NOT EXISTS defines it
--      for a fresh database. Nothing here ever updates or deletes a row.
--
-- NOT touched: health_assessment_requests (exists live from the superseded
-- request-system migration; unused by the app — candidate for a later DROP).
-- ============================================================================

BEGIN;

-- 1. Task subtype.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS action TEXT;
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS chk_tasks_action;
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_action CHECK (action IS NULL OR action = 'health_assessment');

-- 3. Undo state (no-op on the live database).
ALTER TABLE health_assessments
  ADD COLUMN IF NOT EXISTS undone_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS undone_by      TEXT REFERENCES users(uid) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS undone_by_name TEXT;

-- 2. Assessment → the task it completed. SET NULL: deleting a task (an
-- existing Owner action) must not delete health data.
ALTER TABLE health_assessments
  ADD COLUMN IF NOT EXISTS task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_assessments_task ON health_assessments(task_id);

-- 4. Audit trail.
CREATE TABLE IF NOT EXISTS health_assessment_activities (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id              TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  owner_id             TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  sow_id               TEXT REFERENCES sows(id) ON DELETE CASCADE,
  health_assessment_id TEXT REFERENCES health_assessments(id) ON DELETE SET NULL,
  caretaker_id         TEXT REFERENCES caretakers(id) ON DELETE SET NULL,
  actor_uid            TEXT NOT NULL,
  actor_name           TEXT NOT NULL DEFAULT '',
  action               TEXT NOT NULL CHECK (action IN ('completed', 'updated', 'undone')),
  sow_number           TEXT NOT NULL DEFAULT '',
  risk_level           TEXT CHECK (risk_level IN ('low', 'medium', 'high')),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE health_assessment_activities
  ADD COLUMN IF NOT EXISTS task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_haa_farm_created ON health_assessment_activities(farm_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_haa_assessment ON health_assessment_activities(health_assessment_id);
CREATE INDEX IF NOT EXISTS idx_haa_task ON health_assessment_activities(task_id);

COMMIT;
