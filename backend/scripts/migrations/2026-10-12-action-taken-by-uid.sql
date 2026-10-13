-- ============================================================================
-- 2026-10-12 — Health Assessment "Action Taken": who recorded it (account)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change (every assessment query selects the new column).
-- Idempotent: safe to re-run.
--
-- health_assessments.action_taken_by keeps the display label
-- ("Name • Role"); action_taken_by_uid adds the account that saved it, so a
-- viewer sees "Recorded by You" for their own entry. Older entries stay NULL
-- (their label is shown as before).
-- ============================================================================

BEGIN;

ALTER TABLE health_assessments ADD COLUMN IF NOT EXISTS action_taken_by_uid TEXT;

COMMIT;
