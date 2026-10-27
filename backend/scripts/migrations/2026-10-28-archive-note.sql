-- ============================================================================
-- 2026-10-28 — Archive → Other: why she's leaving, in the farmer's words
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — existing
-- sows keep working (the new column stays NULL).
--
-- sows.archive_note — what the farmer typed when archiving her as "Other"
--   (up to 120 letters); cleared when she's restored.
-- ============================================================================

BEGIN;

ALTER TABLE sows ADD COLUMN IF NOT EXISTS archive_note TEXT;
ALTER TABLE sows DROP CONSTRAINT IF EXISTS chk_archive_note;
ALTER TABLE sows ADD CONSTRAINT chk_archive_note CHECK (
  archive_note IS NULL OR char_length(archive_note) <= 120
);

COMMIT;
