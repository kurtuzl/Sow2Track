-- ============================================================================
-- 2026-10-30 — Mistakes you can take back (Undo / Remove (mistake) / Restore)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — nothing
-- existing changes.
--
-- set_aside_tasks — an open task taken off the lists because her plan isn't
--   needed any more (pregnancy lost, sow archived, litter ended…) or she was
--   archived. Kept whole (task), so taking the cause back puts it back as it
--   was. reason = the same words as vaccination_records.not_needed_reason.
--
-- sows.archive_snapshot — how she was when archived: her caretaker and the
--   pregnancy archiving ended, so Restore brings them back.
--
-- breedings.undo_snapshot — what the latest save did (confirm, not pregnant,
--   pregnancy lost, farrowing, weaning), who and when — so Undo / Remove
--   (mistake) takes exactly that back (e.g. care ticked at farrowing).
--
-- sows.corrections / breedings.corrections — her history's notes: "Removed
--   by …", "Restored by …" ([{ what, by, role, at }]).
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS set_aside_tasks (
  task_id               TEXT PRIMARY KEY,
  farm_id               TEXT NOT NULL,
  sow_id                TEXT,
  vaccination_record_id TEXT,
  reason                TEXT NOT NULL,
  task                  JSONB NOT NULL,
  set_aside_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_set_aside_tasks_sow ON set_aside_tasks (sow_id);
CREATE INDEX IF NOT EXISTS idx_set_aside_tasks_record ON set_aside_tasks (vaccination_record_id);

ALTER TABLE sows ADD COLUMN IF NOT EXISTS archive_snapshot JSONB;
ALTER TABLE sows ADD COLUMN IF NOT EXISTS corrections JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS undo_snapshot JSONB;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS corrections JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMIT;
