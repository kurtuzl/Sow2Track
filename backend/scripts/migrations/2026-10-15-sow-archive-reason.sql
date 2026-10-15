-- ============================================================================
-- 2026-10-15 — "Why is she leaving?" when archiving a sow
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — no existing
-- row is changed (archived sows keep archive_reason = NULL: "not asked").
--
-- sows.archive_reason — sold / culled / died / other, asked when she is
-- archived; cleared when she is restored.
-- ============================================================================

BEGIN;

ALTER TABLE sows ADD COLUMN IF NOT EXISTS archive_reason TEXT;

ALTER TABLE sows DROP CONSTRAINT IF EXISTS sows_archive_reason_check;
ALTER TABLE sows ADD CONSTRAINT sows_archive_reason_check
  CHECK (archive_reason IS NULL OR archive_reason IN ('sold', 'culled', 'died', 'other'));

COMMIT;
