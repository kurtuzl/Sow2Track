-- Action Taken timestamp + "Action Taken Updated" history (2026-10-08).
--
-- Action Taken is an optional follow-up to a submitted assessment: not part
-- of the submission form, added/edited later from View Assessment through the
-- existing PATCH. Two additive changes:
--
-- 1. health_assessments.action_taken_at — when Action Taken was last saved
--    (shown as "Updated …" under it). NULL for assessments whose Action Taken
--    predates this column or was never recorded; not backfilled, since the
--    real time isn't known.
-- 2. health_assessment_activities.action also allows 'action_updated' — the
--    History entry for an edit that changed only Action Taken (an edit that
--    also changes the checklist stays 'updated').
--
-- Safe to re-run.

BEGIN;

ALTER TABLE health_assessments ADD COLUMN IF NOT EXISTS action_taken_at TIMESTAMPTZ;

ALTER TABLE health_assessment_activities DROP CONSTRAINT IF EXISTS health_assessment_activities_action_check;
ALTER TABLE health_assessment_activities ADD CONSTRAINT health_assessment_activities_action_check
  CHECK (action IN ('completed', 'updated', 'action_updated', 'undone'));

COMMIT;
