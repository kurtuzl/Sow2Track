-- ============================================================================
-- 2026-10-26 — How her litter ended, in more detail
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — existing
-- records keep working (the new columns stay NULL).
--
-- breedings.weaned_on may now be her farrowing day itself, for "all piglets
--   died" / "taken from her" (the server still asks 21 days for "weaned").
-- breedings.weaned_count — how many piglets were weaned (optional).
-- breedings.litter_taken_to — "taken from her": where the piglets went —
--   'bottle' (bottle-fed), 'sow' (another nursing sow here), 'farm' (another
--   farm) or 'with-her' (left the farm with her: sold / culled).
-- breedings.litter_taken_sow_id / litter_taken_sow_tag — that other sow (the
--   tag is kept so the history still reads right if she's later removed).
-- breedings.litter_end_why — why: 'no-milk', 'sick', 'sow-died', 'crushing'.
-- ============================================================================

BEGIN;

ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_weaned_after_farrowing;
ALTER TABLE breedings ADD CONSTRAINT chk_weaned_after_farrowing CHECK (
  weaned_on IS NULL OR (farrowing_date IS NOT NULL AND weaned_on >= farrowing_date)
);

ALTER TABLE breedings ADD COLUMN IF NOT EXISTS weaned_count INTEGER;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS litter_taken_to TEXT;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS litter_taken_sow_id TEXT;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS litter_taken_sow_tag TEXT;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS litter_end_why TEXT;

ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_weaned_count;
ALTER TABLE breedings ADD CONSTRAINT chk_weaned_count CHECK (weaned_count IS NULL OR weaned_count BETWEEN 0 AND 99);
ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_litter_taken_to;
ALTER TABLE breedings ADD CONSTRAINT chk_litter_taken_to CHECK (
  litter_taken_to IS NULL OR litter_taken_to IN ('bottle', 'sow', 'farm', 'with-her')
);
ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_litter_end_why;
ALTER TABLE breedings ADD CONSTRAINT chk_litter_end_why CHECK (
  litter_end_why IS NULL OR litter_end_why IN ('no-milk', 'sick', 'sow-died', 'crushing')
);

COMMIT;
