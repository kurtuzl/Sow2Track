-- ============================================================================
-- 2026-10-27 — "What happened to all her piglets?" in three choices
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — existing
-- records keep working ("fostered" stays for older records and for archiving
-- a nursing sow).
--
-- breedings.litter_end_reason — new 'gone': all piglets left her early
--   (sold or moved).
-- breedings.litter_end_why — for "All died": 'sick' (diarrhea or sick),
--   'weak' or 'other'.
-- breedings.litter_end_note — what the farmer typed: the "Other" reason for
--   All died, or what happened for Gone early (optional, up to 120 letters).
-- ============================================================================

BEGIN;

ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_litter_end_reason;
ALTER TABLE breedings DROP CONSTRAINT IF EXISTS breedings_litter_end_reason_check;
ALTER TABLE breedings ADD CONSTRAINT chk_litter_end_reason CHECK (
  litter_end_reason IS NULL OR litter_end_reason IN ('weaned', 'died', 'fostered', 'gone')
);

ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_litter_end_why;
ALTER TABLE breedings DROP CONSTRAINT IF EXISTS breedings_litter_end_why_check;
ALTER TABLE breedings ADD CONSTRAINT chk_litter_end_why CHECK (
  litter_end_why IS NULL OR litter_end_why IN ('no-milk', 'sick', 'sow-died', 'crushing', 'weak', 'other')
);

ALTER TABLE breedings ADD COLUMN IF NOT EXISTS litter_end_note TEXT;
ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_litter_end_note;
ALTER TABLE breedings ADD CONSTRAINT chk_litter_end_note CHECK (
  litter_end_note IS NULL OR char_length(litter_end_note) <= 120
);

COMMIT;
