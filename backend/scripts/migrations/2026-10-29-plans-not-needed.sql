-- ============================================================================
-- 2026-10-29 — Plans "Not needed" (kept, never deleted)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — existing
-- plans keep working (the new column stays NULL).
--
-- vaccination_records.not_needed_reason — why a plan that was never done
--   isn't needed any more (kept in her history, folded "N plans not needed"):
--     pregnancy-lost  her pregnancy was lost
--     sow-archived    she was archived (sold / culled / other)
--     sow-died        she died
--     piglets-sold    her piglets were sold
--     piglets-gone    her piglets left the farm
--     piglets-died    all her piglets died
--     no-piglets      0 born alive
--     foster-litter   her piglets joined another sow's litter (its plans cover them)
--   NULL = still a plan. Only on a plan not done yet.
-- ============================================================================

BEGIN;

ALTER TABLE vaccination_records ADD COLUMN IF NOT EXISTS not_needed_reason TEXT;
ALTER TABLE vaccination_records DROP CONSTRAINT IF EXISTS chk_vax_not_needed_reason;
ALTER TABLE vaccination_records ADD CONSTRAINT chk_vax_not_needed_reason CHECK (
  not_needed_reason IS NULL OR (
    NOT completed AND not_needed_reason IN (
      'pregnancy-lost', 'sow-archived', 'sow-died', 'piglets-sold',
      'piglets-gone', 'piglets-died', 'no-piglets', 'foster-litter'
    )
  )
);

COMMIT;
