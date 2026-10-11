-- ============================================================================
-- 2026-10-11 — "Vaccination, Medication & Practice" task category
-- ============================================================================
-- Follows 2026-10-11-vaccination-record-tasks.sql. A task for a planned
-- vaccine / medication / practice now has its own category, 'vaccination'
-- (instead of Health Monitoring): choosing it means choosing one of a sow's
-- plans, and every 'vaccination_record' task uses it (enforced by the API).
-- Only the allowed category list changes; no existing row uses the new value.
-- Idempotent: safe to re-run.
-- ============================================================================

BEGIN;

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_category_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_category_check CHECK (
  category IN ('general', 'feeding', 'cleaning', 'health-monitoring', 'farrowing', 'assisted-farrowing', 'vaccination')
);

COMMIT;
