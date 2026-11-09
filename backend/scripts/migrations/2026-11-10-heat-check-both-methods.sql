-- ============================================================================
-- 2026-11-10 — A heat check can use both ways: pressing and the boar
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only widens the list —
-- existing checks stay valid.
--
-- pregnancy_checks.method gains 'back-pressure+boar' (she was pressed on her
-- back and placed beside the boar in the same check).
-- ============================================================================

BEGIN;

ALTER TABLE pregnancy_checks DROP CONSTRAINT IF EXISTS pregnancy_checks_method_check;
ALTER TABLE pregnancy_checks ADD CONSTRAINT pregnancy_checks_method_check
  CHECK (method IN ('boar', 'back-pressure', 'back-pressure+boar', 'ultrasound'));

COMMIT;
