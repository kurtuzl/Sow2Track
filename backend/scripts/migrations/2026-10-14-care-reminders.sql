-- ============================================================================
-- 2026-10-14 — Reminders for the Owner's own care plans
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — no existing
-- row is changed.
--
-- notifications — careDue ("Due today: Mycoplasma Vaccine · Archive Test")
-- and careOverdue, for a planned vaccine / medication / practice the Owner
-- kept (not given to a caretaker as a task). The plan's id travels in
-- notifications.data (planId), so no new column.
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
  -- 2026-10-14 Reminders for the Owner's own care plans.
  'careDue', 'careOverdue'
));

COMMIT;
