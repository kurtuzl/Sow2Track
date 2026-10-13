-- ============================================================================
-- 2026-10-12 — Guided pregnancy check (heat checks)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — no existing
-- row is changed.
--
-- pregnancy_checks: one row per heat check (boar / back pressure) or scan
-- (ultrasound) recorded for a breeding that is waiting for its pregnancy
-- check. attempt_date is the breeding date of the attempt it belongs to, so a
-- rebreed (same breeding row, new date) starts fresh windows while the old
-- checks stay in her history. The Owner still decides (Confirm /
-- Unsuccessful); a check never changes pregnancy_status.
--
-- notifications: three new types — heatCheckDue / secondHeatCheckDue
-- (reminders on Day 18 and Day 38) and heatCheckRecorded (a caretaker
-- recorded a check; the Owner is told).
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS pregnancy_checks (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id          TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  breeding_id      TEXT NOT NULL REFERENCES breedings(id) ON DELETE CASCADE,
  sow_id           TEXT NOT NULL REFERENCES sows(id) ON DELETE CASCADE,
  attempt_date     DATE NOT NULL,
  check_date       DATE NOT NULL,
  method           TEXT NOT NULL CHECK (method IN ('boar', 'back-pressure', 'ultrasound')),
  result           TEXT NOT NULL CHECK (result IN ('heat', 'no-heat', 'pregnant', 'not-pregnant')),
  notes            TEXT NOT NULL DEFAULT '',
  checked_by_uid   TEXT REFERENCES users(uid) ON DELETE SET NULL,
  checked_by_role  TEXT NOT NULL CHECK (checked_by_role IN ('Owner', 'Caretaker')),
  checked_by_name  TEXT NOT NULL DEFAULT '',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pregnancy_checks_breeding ON pregnancy_checks (breeding_id);
CREATE INDEX IF NOT EXISTS idx_pregnancy_checks_farm ON pregnancy_checks (farm_id);

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN (
  'farmInvitation', 'sowAssigned', 'taskAssigned', 'taskCompleted',
  'taskCompletedByOwner', 'taskCreated', 'taskDeleted', 'taskDeletedByOwner',
  'taskEdited', 'taskEditedByOwner', 'taskOverdue', 'taskReminder', 'taskReopened',
  'farrowingRecorded', 'farrowingReminder', 'healthAssessmentCreated',
  'sowAttention', 'caretakerJoined', 'invitationDeclined', 'caretakerLeaveRequested',
  'taskReopenedByOwner', 'taskUnassigned', 'sowUnassigned', 'farrowingRecordedByOwner',
  'healthAssessmentCreatedByOwner', 'leaveRequestDeclined', 'removedFromFarm',
  'breedingRecordedByOwner', 'pregnancyConfirmedByOwner', 'gestationReopenedByOwner',
  'breedingRemovedByOwner', 'healthAssessmentUpdatedByOwner', 'healthAssessmentUpdated',
  'healthAssessmentDeletedByOwner', 'breedingUpdatedByOwner',
  'breedingUnsuccessfulByOwner', 'rebreedingRecordedByOwner',
  'healthAssessmentRequested', 'healthAssessmentRequestCompleted', 'healthAssessmentUndone',
  'careUpdatedByCaretaker', 'carePlanningChanged',
  'heatCheckDue', 'secondHeatCheckDue', 'heatCheckRecorded'
));

COMMIT;
