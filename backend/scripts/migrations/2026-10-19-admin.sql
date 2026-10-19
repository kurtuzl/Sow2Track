-- ============================================================================
-- 2026-10-19 — Sow2Track Admin (account recovery, step 3)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run.
--
-- admin_actions: every action the Sow2Track team takes on an account (send a
-- reset link, sign out everywhere, disable / enable, change an Owner's login
-- email) — who, what, when, and why. Rows are only ever added, never changed.
--
-- The team's account (sow2track.capstone@outlook.ph) becomes the Admin. It
-- is a separate account — no Owner or caretaker changes.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS admin_actions (
  id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  admin_uid     TEXT NOT NULL REFERENCES users(uid),
  target_uid    TEXT NOT NULL,
  action        TEXT NOT NULL CHECK (action IN (
                  'sendResetLink', 'signOutEverywhere', 'disable', 'enable', 'changeLoginEmail'
                )),
  -- What changed and what was checked (e.g. old/new email, identity checks).
  details       JSONB NOT NULL DEFAULT '{}'::jsonb,
  reason        TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_actions_target_idx ON admin_actions (target_uid, created_at DESC);
CREATE INDEX IF NOT EXISTS admin_actions_created_idx ON admin_actions (created_at DESC);

UPDATE users SET role = 'Admin', updated_at = now()
WHERE lower(email) = 'sow2track.capstone@outlook.ph';

COMMIT;
