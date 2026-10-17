-- ============================================================================
-- 2026-10-17 — Why her litter ended
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — existing
-- weanings are marked 'weaned' (the only way a litter could end before).
--
-- breedings.litter_end_reason — with weaned_on: why her litter ended that
--   day — 'weaned' (normal), 'died' (all piglets died) or 'fostered' (moved
--   to another sow). Any of them ends her After Farrowing stage. NULL while
--   the litter is still nursing.
-- ============================================================================

BEGIN;

ALTER TABLE breedings ADD COLUMN IF NOT EXISTS litter_end_reason TEXT;

ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_litter_end_reason;
ALTER TABLE breedings ADD CONSTRAINT chk_litter_end_reason CHECK (
  litter_end_reason IS NULL OR litter_end_reason IN ('weaned', 'died', 'fostered')
);

UPDATE breedings SET litter_end_reason = 'weaned'
WHERE weaned_on IS NOT NULL AND litter_end_reason IS NULL;

COMMIT;
