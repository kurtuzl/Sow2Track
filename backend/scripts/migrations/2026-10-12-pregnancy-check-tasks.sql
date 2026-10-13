-- ============================================================================
-- 2026-10-12 — Pregnancy check, part 2: caretaker decisions, Heat Check
-- tasks, who decided, last-day reminders
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds — no existing
-- row is changed.
--
-- caretakers.can_decide_pregnancy — the Owner's switch: the caretaker may
--   Confirm / mark Unsuccessful on their own sows (off by default).
-- tasks — the 'heat-check' category and the 'heat_check' action: a task
--   completed by recording a heat check for its sow.
-- pregnancy_checks.task_id — the Heat Check task a check completed (removing
--   the check reopens it; undoing the task removes the check).
-- breedings.pregnancy_decided_by_* — who confirmed / marked unsuccessful.
-- notifications — heatCheckLastDay, pregnancyConfirmedByCaretaker,
--   breedingUnsuccessfulByCaretaker, pregnancyDecisionChanged.
-- ============================================================================

BEGIN;

ALTER TABLE caretakers ADD COLUMN IF NOT EXISTS can_decide_pregnancy BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_category_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_category_check CHECK (
  category IN ('general', 'feeding', 'cleaning', 'health-monitoring', 'farrowing', 'assisted-farrowing', 'vaccination',
               'heat-check')
);
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS chk_tasks_action;
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_action CHECK (
  action IS NULL OR action IN ('health_assessment', 'vaccination_record', 'heat_check')
);

ALTER TABLE pregnancy_checks ADD COLUMN IF NOT EXISTS task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL;

ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pregnancy_decided_by_uid TEXT REFERENCES users(uid) ON DELETE SET NULL;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pregnancy_decided_by_name TEXT;
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pregnancy_decided_by_role TEXT
  CHECK (pregnancy_decided_by_role IS NULL OR pregnancy_decided_by_role IN ('Owner', 'Caretaker'));
ALTER TABLE breedings ADD COLUMN IF NOT EXISTS pregnancy_decided_at TIMESTAMPTZ;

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
  'pregnancyDecisionChanged'
));

COMMIT;
