-- ============================================================================
-- 2026-11-09 — The guided tour: has this account seen it (Web / phone)?
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds.
--
-- users.tour_seen_web   — when the Owner first finished or skipped the Web tour.
-- users.tour_seen_phone — the same for the phone app (Owner or Caretaker).
-- NULL = not seen yet: the app shows the tour by itself once.
--
-- Accounts that already exist when this runs are marked as seen, so the tour
-- only pops up by itself for NEW accounts. Anyone can still open it any time
-- from Settings → Take the tour. (Re-running changes nothing: the marking only
-- happens the first time, when the columns are added.)
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'tour_seen_web'
  ) THEN
    ALTER TABLE users ADD COLUMN tour_seen_web TIMESTAMPTZ;
    UPDATE users SET tour_seen_web = now();
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'tour_seen_phone'
  ) THEN
    ALTER TABLE users ADD COLUMN tour_seen_phone TIMESTAMPTZ;
    UPDATE users SET tour_seen_phone = now();
  END IF;
END $$;

COMMIT;
