-- ============================================================================
-- 2026-10-13 — Farrowing hand-over
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — no existing
-- row is changed.
--
-- breedings.farrowing_caretaker_id — who records THIS pregnancy's farrowing:
--   NULL = the Owner (default); a caretaker id = the Owner handed it over on
--   the gestation card. Being assigned to the sow alone no longer lets a
--   caretaker record her farrowing. A new pregnancy starts as NULL again.
-- notifications — farrowingHandedOver, farrowingTakenBack.
-- ============================================================================

BEGIN;

ALTER TABLE breedings ADD COLUMN IF NOT EXISTS farrowing_caretaker_id TEXT
  REFERENCES caretakers(id) ON DELETE SET NULL;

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
  'heatCheckDue', 'secondHeatCheckDue', 'heatCheckRecorded',
  'heatCheckLastDay', 'pregnancyConfirmedByCaretaker', 'breedingUnsuccessfulByCaretaker',
  'pregnancyDecisionChanged',
  -- 2026-10-13 Farrowing hand-over.
  'farrowingHandedOver', 'farrowingTakenBack'
));

COMMIT;
