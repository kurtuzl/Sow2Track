-- ============================================================================
-- 2026-10-31 — Admin help desk: help requests and one-time codes
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run.
--
-- help_requests: an Owner who can't get in sends one from the login page
-- ("Request help from the team") — no login needed. The team sees them in
-- the Admin page's Requests tab.
--
-- admin_codes: a 6-digit code the app makes for one account. The team emails
-- it by hand to the recovery email SAVED on the account; the Owner sends it
-- back and the app checks it. Only a hash is stored. A login-email change
-- "confirmed by code" needs a checked, unused code from the last 30 minutes.
--
-- admin_actions: two more actions in the log — 'issueCode' and
-- 'closeRequest'.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS help_requests (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name           TEXT NOT NULL,
  farm_name      TEXT NOT NULL DEFAULT '',
  old_email      TEXT NOT NULL DEFAULT '',
  contact_email  TEXT NOT NULL,
  message        TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  done_by        TEXT REFERENCES users(uid),
  done_at        TIMESTAMPTZ,
  done_note      TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS help_requests_status_idx ON help_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS help_requests_contact_idx ON help_requests (lower(contact_email), created_at DESC);

CREATE TABLE IF NOT EXISTS admin_codes (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  target_uid   TEXT NOT NULL,
  code_hash    TEXT NOT NULL,
  sent_to      TEXT NOT NULL,
  created_by   TEXT NOT NULL REFERENCES users(uid),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  attempts     INT NOT NULL DEFAULT 0,
  verified_at  TIMESTAMPTZ,
  used_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS admin_codes_target_idx ON admin_codes (target_uid, created_at DESC);

ALTER TABLE admin_actions DROP CONSTRAINT IF EXISTS admin_actions_action_check;
ALTER TABLE admin_actions ADD CONSTRAINT admin_actions_action_check CHECK (action IN (
  'sendResetLink', 'signOutEverywhere', 'disable', 'enable', 'changeLoginEmail',
  'issueCode', 'closeRequest'
));

COMMIT;
