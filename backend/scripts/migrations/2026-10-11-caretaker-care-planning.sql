-- ============================================================================
-- 2026-10-11 — Caretaker Care Planning (Vaccination, Medication & Practice)
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change (record and caretaker reads select the new columns).
-- Idempotent: safe to re-run.
--
-- The Owner plans care; a caretaker carries it out. Per caretaker, the Owner
-- can turn on "Care Planning" (Caretaker Details → Responsibilities) so the
-- caretaker can also plan, change and remove care for their assigned sows —
-- e.g. while the Owner is away. Every caretaker, switch or not, can mark
-- planned care done, undo their OWN completion, and record care they gave.
--   1. caretakers.can_manage_care — the switch (default off).
--   2. vaccination_records.created_by_uid — who added the record (NULL =
--      before this change, treated as the Owner's).
--   3. vaccination_records.completed_by_uid — who marked it done (only they,
--      or the Owner, may undo it).
--   4. Backfill completed_by_uid from the existing "Name • Role" label where
--      it matches exactly one person on the farm; an already-done ("record
--      done") entry was added by the same person.
--   5. Two notification types: careUpdatedByCaretaker (to the Owner) and
--      carePlanningChanged (to the caretaker).
-- ============================================================================

BEGIN;

-- 1. The switch.
ALTER TABLE caretakers ADD COLUMN IF NOT EXISTS can_manage_care BOOLEAN NOT NULL DEFAULT false;

-- 2–3. Who added / who completed.
ALTER TABLE vaccination_records ADD COLUMN IF NOT EXISTS created_by_uid TEXT
  REFERENCES users(uid) ON DELETE SET NULL;
ALTER TABLE vaccination_records ADD COLUMN IF NOT EXISTS completed_by_uid TEXT
  REFERENCES users(uid) ON DELETE SET NULL;

-- 4. Backfill — caretakers ("Name • Caretaker").
UPDATE vaccination_records vr
SET completed_by_uid = c.caretaker_uid
FROM caretakers c
JOIN users u ON u.uid = c.caretaker_uid
WHERE vr.completed
  AND vr.completed_by_uid IS NULL
  AND c.farm_id = vr.farm_id
  AND c.caretaker_uid IS NOT NULL
  AND vr.completed_by = COALESCE(NULLIF(u.display_name, ''), u.email, c.email) || ' • Caretaker'
  AND (
    SELECT count(*) FROM caretakers c2 JOIN users u2 ON u2.uid = c2.caretaker_uid
    WHERE c2.farm_id = vr.farm_id
      AND vr.completed_by = COALESCE(NULLIF(u2.display_name, ''), u2.email, c2.email) || ' • Caretaker'
  ) = 1;

-- 4. Backfill — the Owner ("Name • Owner").
UPDATE vaccination_records vr
SET completed_by_uid = vr.owner_id
FROM users u
WHERE vr.completed
  AND vr.completed_by_uid IS NULL
  AND u.uid = vr.owner_id
  AND vr.completed_by = COALESCE(NULLIF(u.display_name, ''), u.email, 'Owner') || ' • Owner';

-- 4. An already-done entry was added by whoever did it.
UPDATE vaccination_records
SET created_by_uid = completed_by_uid
WHERE is_ad_hoc AND created_by_uid IS NULL AND completed_by_uid IS NOT NULL;

-- 5. Notification types (same list as backend/scripts/neon-schema.sql).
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
  'careUpdatedByCaretaker', 'carePlanningChanged'
));

COMMIT;
