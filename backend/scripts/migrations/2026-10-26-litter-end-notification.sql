-- ============================================================================
-- 2026-10-26 — "Ana recorded: LW-21's litter ended" (the Owner is told)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — no existing
-- row is changed.
--
-- notifications: one new type — litterEndRecorded (a caretaker recorded how
-- a litter ended: weaned / all piglets died / taken from her; when "Sow
-- died" was picked, the Owner is asked to archive her).
-- ============================================================================

BEGIN;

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
  'farrowingHandedOver', 'farrowingTakenBack',
  'careDue', 'careOverdue',
  'pregnancyDecisionDue',
  -- 2026-10-19 A caretaker's note on a task they finished.
  'taskNoteAdded',
  -- 2026-10-26 A caretaker recorded how a litter ended.
  'litterEndRecorded'
));

COMMIT;
