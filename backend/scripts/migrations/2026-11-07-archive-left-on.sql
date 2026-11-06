-- ============================================================================
-- 2026-11-07 — Archive: the day she left, and what happened
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — existing
-- sows keep working (the new columns stay NULL; the apps then show the day
-- she was archived, as before).
--
-- sows.left_on     — the day she died / was sold / culled / left (asked when
--                    archiving; today unless the farmer picks an earlier day).
-- sows.archive_why — what happened, optional: died (sick, birth, injured,
--                    heat, unknown, other) or culled (old, small-litters,
--                    not-pregnant, legs, sick, other) — "other" comes
--                    with archive_note (what happened, typed).
-- sows.archive_note is now kept for every reason (was "Other" only).
-- All three are cleared when she's restored.
-- ============================================================================

BEGIN;

ALTER TABLE sows ADD COLUMN IF NOT EXISTS left_on DATE;
ALTER TABLE sows ADD COLUMN IF NOT EXISTS archive_why TEXT;
ALTER TABLE sows DROP CONSTRAINT IF EXISTS chk_archive_why;
ALTER TABLE sows ADD CONSTRAINT chk_archive_why CHECK (
  archive_why IS NULL OR archive_why IN (
    'sick', 'birth', 'injured', 'heat', 'unknown',
    'old', 'small-litters', 'not-pregnant', 'legs', 'other'
  )
);

COMMIT;
