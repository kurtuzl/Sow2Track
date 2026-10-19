-- ============================================================================
-- 2026-10-19 — Account contact (account recovery, step 2)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — no existing
-- row is changed.
--
-- users.phone: optional, contact only (never a login). A caretaker's is seen
-- by them and their farm owner — so the owner can reach them and confirm it's
-- really them before helping with their login.
--
-- users.recovery_email: Owners only, optional. A second email, used only by
-- the Sow2Track team to confirm it's really the owner if they are ever locked
-- out of their login email. Never used to log in.
-- ============================================================================

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_email TEXT;

COMMIT;
