-- ============================================================================
-- 2026-11-08 — A sow's pen moves in each cycle
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — existing
-- cycles keep working (the new columns stay NULL = not moved).
--
-- When "Transfer to Farrowing Pen" is marked done the apps may ask which pen
-- she is in now; when her litter ends (or her pregnancy is lost after the
-- move) they may ask which pen she goes back to. Both optional.
--
-- breedings.pen_before_move — her pen before the farrowing pen
-- breedings.pen_moved_to    — the pen she was moved to (farrowing pen)
-- breedings.pen_moved_on    — the day
-- breedings.pen_before_back — her pen before going back (for Undo)
-- breedings.pen_back_to     — the pen she went back to
-- breedings.pen_back_on     — the day
-- Her own pen (sows.pen) is updated with each move.
-- ============================================================================

BEGIN;

ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pen_before_move TEXT;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pen_moved_to TEXT;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pen_moved_on DATE;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pen_before_back TEXT;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pen_back_to TEXT;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pen_back_on DATE;

COMMIT;
