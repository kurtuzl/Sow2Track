-- ============================================================================
-- 2026-10-17 — Weaning
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — no existing
-- row is changed.
--
-- breedings.weaned_on — the day her litter was weaned (or her piglets died /
--   were moved to another sow). One cycle at a time: she can be bred again
--   only once her litter is weaned (or 37 days after farrowing), and weaning
--   ends her After Farrowing stage. NULL = not weaned (yet). Always after her
--   farrowing day.
-- ============================================================================

BEGIN;

ALTER TABLE breedings ADD COLUMN IF NOT EXISTS weaned_on DATE;

ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_weaned_after_farrowing;
ALTER TABLE breedings ADD CONSTRAINT chk_weaned_after_farrowing CHECK (
  weaned_on IS NULL OR (farrowing_date IS NOT NULL AND weaned_on > farrowing_date)
);

COMMIT;
