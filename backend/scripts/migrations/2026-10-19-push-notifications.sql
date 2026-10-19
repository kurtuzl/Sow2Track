-- ============================================================================
-- 2026-10-19 — Push notifications (Android, Firebase Cloud Messaging)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — no existing
-- row is changed.
--
-- push_tokens: each signed-in phone's device ID (FCM token). One person can
-- have several phones; a token is removed on log out, or when Firebase says
-- it no longer works.
--
-- notifications.pushed_at: when the pop-up for this notification was sent
-- (null — not yet). The sender only picks up new ones (made in the last few
-- minutes), so older notifications never pop up.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS push_tokens (
  token         TEXT PRIMARY KEY,
  user_uid      TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  platform      TEXT NOT NULL DEFAULT 'android',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_tokens_user_uid_idx ON push_tokens (user_uid);

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS pushed_at TIMESTAMPTZ;

COMMIT;
