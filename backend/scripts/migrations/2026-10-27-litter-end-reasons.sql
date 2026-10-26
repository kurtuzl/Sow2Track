-- ============================================================================
-- 2026-10-27 — One reason per button: why all died / what happened (gone)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only widens a check —
-- no row is changed.
--
-- breedings.litter_end_why — new values:
--   All died: 'crushed', 'diarrhea', 'cold' (with 'sick', 'weak', 'other').
--   Gone early: 'sold', 'to-sow' (given to another sow), 'bottle' (fed by
--   bottle), or 'other' (typed in litter_end_note).
-- ============================================================================

BEGIN;

ALTER TABLE breedings DROP CONSTRAINT IF EXISTS chk_litter_end_why;
ALTER TABLE breedings DROP CONSTRAINT IF EXISTS breedings_litter_end_why_check;
ALTER TABLE breedings ADD CONSTRAINT chk_litter_end_why CHECK (
  litter_end_why IS NULL OR litter_end_why IN (
    'no-milk', 'sick', 'sow-died', 'crushing',
    'weak', 'other', 'crushed', 'diarrhea', 'cold',
    'sold', 'to-sow', 'bottle'
  )
);

COMMIT;
