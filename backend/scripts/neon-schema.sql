-- ============================================================================
-- Sow2Track — Neon PostgreSQL schema (first migration target)
-- ============================================================================
-- Source: the reviewed Firestore -> PostgreSQL migration package
-- (schema audit -> correctness review -> 6 final migration decisions).
-- This file is DESIGN OUTPUT ONLY: it has not been executed against any
-- database, local or Neon. Review before running it anywhere.
--
-- Key decisions baked into this schema (see migration package for full
-- rationale):
--   1. Every table's primary key is TEXT, defaulting to gen_random_uuid()::text
--      for NEW rows. Existing Firestore document IDs are preserved verbatim
--      on migrated rows (no old-id -> new-id remapping table/system).
--   2. tasks.due_time stays TEXT (preserves the "HH:mm" API/data shape as-is;
--      no TIME conversion in this first migration).
--   3. Only constraints required to preserve CURRENT application behavior are
--      included: role/status/category/risk-level CHECKs, one-active-breeding
--      -per-sow, litter-sum arithmetic, case-insensitive tag/boar-number
--      uniqueness per farm, users.email UNIQUE.
--   4. Optional/new "hardening" constraints (e.g. a notifications recipient
--      CHECK requiring owner_id or caretaker_id to be set) are deliberately
--      OMITTED — not required for 1:1 behavior with Firestore today.
--   5. ON DELETE behavior (RESTRICT / SET NULL / CASCADE) matches the
--      reviewed schema, including the deliberate choice of RESTRICT (not
--      CASCADE) wherever Firestore today leaves silent orphans rather than
--      cascading deletes — a NOT NULL FK cannot replicate "silent orphan",
--      so RESTRICT is the closest non-silent equivalent.
--   6. Firebase Authentication is unchanged. users.uid is the Firebase Auth
--      UID (TEXT), not a PostgreSQL-generated value, and remains the
--      identity key for the whole schema.
--
-- Extension required for gen_random_uuid(): pgcrypto (Neon has this
-- available; enabling it is a one-line, reversible DDL statement, included
-- below as the first statement for that reason).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. users
-- ============================================================================
-- users.uid is NOT a generated default — it is always the existing Firebase
-- Auth UID, for both migrated rows and any new rows the (eventually
-- rewritten) backend creates. Firebase Auth remains the identity provider
-- (decision #6), so there is no gen_random_uuid() default here.
CREATE TABLE users (
  uid                   TEXT PRIMARY KEY,
  email                 TEXT NOT NULL UNIQUE,
  display_name          TEXT NOT NULL,
  role                  TEXT NOT NULL CHECK (role IN ('Owner', 'Caretaker', 'Admin')),
  -- farm_id / migrated_farm_id reference farms(id), but farms does not exist
  -- yet at this point in the script (farms.owner_id references users.uid).
  -- The FK constraints for these two columns are added further below, via
  -- ALTER TABLE, immediately after farms is created — this is the one
  -- unavoidable circular dependency in the schema (decision: resolve via a
  -- deferred ALTER TABLE, not by dropping either FK).
  farm_id               TEXT,
  migrated_farm_id      TEXT,
  pending_farm_name     TEXT,
  language              TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'tl')),
  -- Optional, contact only (never a login). recovery_email: Owners only,
  -- used only to confirm it's them if locked out (2026-10-19-account-contact.sql).
  phone                 TEXT,
  recovery_email        TEXT,
  -- When the guided tour was first finished/skipped; NULL = show it once
  -- (2026-11-09-tour-seen.sql).
  tour_seen_web         TIMESTAMPTZ,
  tour_seen_phone       TIMESTAMPTZ,
  notification_settings JSONB NOT NULL DEFAULT '{"farrowingReminders":true,"taskReminders":true,"sowAttentionAlerts":true,"caretakerActivity":true,"farrowingPrepDays":7,"taskReminderDays":1,"taskReminderMinutes":15}',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ
);

-- ============================================================================
-- 2. farms
-- ============================================================================
CREATE TABLE farms (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  owner_id     TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  farm_name    TEXT NOT NULL,
  address      TEXT NOT NULL DEFAULT '',
  phone        TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  archived_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_farms_owner ON farms(owner_id);

-- Close the users <-> farms circular dependency now that both tables exist.
-- No delete-user feature exists anywhere in the app today, so ON DELETE
-- SET NULL here is safe: it can only ever fire if a farm is deleted (farms
-- has no delete feature either, only archive), not from a user deletion.
ALTER TABLE users
  ADD CONSTRAINT fk_users_farm
    FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_users_migrated_farm
    FOREIGN KEY (migrated_farm_id) REFERENCES farms(id) ON DELETE SET NULL;

-- ============================================================================
-- 3. caretakers
-- ============================================================================
CREATE TABLE caretakers (
  id                    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id               TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  owner_id              TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  email                 TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'declined')),
  -- caretaker_uid is nullable: a caretaker record exists (as an invitation)
  -- before the invited person has a Firebase Auth account / has accepted.
  caretaker_uid         TEXT REFERENCES users(uid) ON DELETE SET NULL,
  leave_request_status  TEXT CHECK (leave_request_status IN ('pending')),
  leave_request_at      TIMESTAMPTZ,
  -- Phase 1 of the Caretaker Access redesign — Farrowing is a separate,
  -- Owner-granted ACTION PERMISSION, independent of sow ASSIGNMENT
  -- (sows.assigned_to) and independent of farm-membership VIEW access. A
  -- Caretaker may only record a farrowing when BOTH the sow is currently
  -- assigned to them AND this flag is true (see
  -- backend/src/utils/caretakerAccess.js's canRecordFarrowing). Existing rows
  -- were backfilled to true wherever the caretaker already had at least one
  -- assigned sow at migration time, preserving the capability every such
  -- caretaker already had under the old assignment-only rule — see this
  -- migration's own report for the exact backfill statement.
  can_record_farrowing  BOOLEAN NOT NULL DEFAULT false,
  -- Care Planning (Caretaker Details → Responsibilities): also plan, change
  -- and remove vaccination / medication / practice care for assigned sows.
  -- Off: mark planned care done, undo their own completion, record care
  -- given. See 2026-10-11-caretaker-care-planning.sql.
  can_manage_care       BOOLEAN NOT NULL DEFAULT false,
  invited_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  joined_at             TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_caretakers_farm ON caretakers(farm_id);
CREATE INDEX idx_caretakers_uid ON caretakers(caretaker_uid);
-- Partial indexes matching the two "is this person already active
-- somewhere" lookups the app performs today (invite-time and
-- accept-time active-elsewhere checks).
CREATE INDEX idx_caretakers_email_active ON caretakers(email) WHERE status = 'active';
CREATE INDEX idx_caretakers_uid_active ON caretakers(caretaker_uid) WHERE status = 'active';

-- ============================================================================
-- 4. sows
-- ============================================================================
CREATE TABLE sows (
  id                             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id                        TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  owner_id                       TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  tag_id                         TEXT NOT NULL,
  -- How she is identified: ear tag / ear notch / name (NULL = not set yet).
  id_type                        TEXT CHECK (id_type IS NULL OR id_type IN ('ear_tag', 'ear_notch', 'name')),
  looks                          TEXT NOT NULL DEFAULT '',
  -- Where she is now (not an ID: it changes when she moves).
  pen                            TEXT NOT NULL DEFAULT '',
  breed                          TEXT NOT NULL DEFAULT '',
  weight                         TEXT NOT NULL DEFAULT '',
  status                         TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Gestation')),
  notes                          TEXT NOT NULL DEFAULT '',
  previous_gestation_days        INTEGER,
  manual_previous_gestation_days INTEGER,
  archived                       BOOLEAN NOT NULL DEFAULT false,
  archived_at                    TIMESTAMPTZ,
  -- Why she left the farm, asked when archiving; NULL = not archived / not asked.
  archive_reason                 TEXT CHECK (archive_reason IS NULL OR archive_reason IN ('sold', 'culled', 'died', 'other')),
  -- Archived as "Other": why, typed (2026-10-28).
  archive_note                   TEXT CHECK (archive_note IS NULL OR char_length(archive_note) <= 120),
  -- The day she left, and what happened (optional) (2026-11-07).
  left_on                        DATE,
  archive_why                    TEXT CHECK (archive_why IS NULL OR archive_why IN ('sick', 'birth', 'injured', 'heat', 'unknown', 'old', 'small-litters', 'not-pregnant', 'legs', 'other')),
  assigned_to                    TEXT REFERENCES caretakers(id) ON DELETE SET NULL,
  created_at                     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Case-insensitive per-farm uniqueness, matching the app's existing
-- .toLowerCase() duplicate-tag check exactly (a plain UNIQUE(farm_id, tag_id)
-- would be case-sensitive and therefore WEAKER than current behavior).
CREATE UNIQUE INDEX uq_sow_tag_per_farm ON sows (farm_id, lower(tag_id));
CREATE INDEX idx_sows_farm ON sows(farm_id);
CREATE INDEX idx_sows_assigned ON sows(assigned_to);

-- ============================================================================
-- 5. boars
-- ============================================================================
CREATE TABLE boars (
  id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id            TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  owner_id           TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  boar_number        TEXT NOT NULL,
  id_type            TEXT CHECK (id_type IS NULL OR id_type IN ('ear_tag', 'ear_notch', 'name')),
  looks              TEXT NOT NULL DEFAULT '',
  pen                TEXT NOT NULL DEFAULT '',
  breed              TEXT NOT NULL DEFAULT '',
  weight             TEXT NOT NULL DEFAULT '',
  notes              TEXT NOT NULL DEFAULT '',
  registration_date  DATE NOT NULL,
  archived           BOOLEAN NOT NULL DEFAULT false,
  archived_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Case-insensitive per-farm uniqueness, matching the app's existing
-- .toLowerCase() duplicate-boar-number check.
CREATE UNIQUE INDEX uq_boar_number_per_farm ON boars (farm_id, lower(boar_number));
CREATE INDEX idx_boars_farm ON boars(farm_id);

-- ============================================================================
-- 6. breedings
-- ============================================================================
CREATE TABLE breedings (
  id                      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id                 TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  owner_id                TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  -- sow_id is NOT NULL + RESTRICT (not CASCADE): Firestore today never
  -- cascades a sow's deletion into its breeding history, it just leaves the
  -- records as-is. A NOT NULL FK cannot express "orphan silently", so
  -- RESTRICT is the closest non-destructive equivalent — this is a known,
  -- deliberate, non-silent behavior difference from today's Firestore
  -- behavior (flagged during schema review, not a default picked silently).
  sow_id                  TEXT NOT NULL REFERENCES sows(id) ON DELETE RESTRICT,
  boar_id                 TEXT REFERENCES boars(id) ON DELETE SET NULL,
  sow_number              TEXT NOT NULL,
  breed                   TEXT NOT NULL DEFAULT '',
  notes                   TEXT NOT NULL DEFAULT '',
  breeding_date           DATE NOT NULL,
  gestation_days          INTEGER NOT NULL,
  expected_farrowing_date DATE NOT NULL,
  pregnancy_status        TEXT NOT NULL DEFAULT 'pending' CHECK (pregnancy_status IN ('pending', 'confirmed', 'unsuccessful')),
  breeding_attempts       JSONB NOT NULL DEFAULT '[]',
  completed               BOOLEAN NOT NULL DEFAULT false,
  farrowing_date          DATE,
  total_born              INTEGER,
  born_alive              INTEGER,
  stillborn               INTEGER,
  mummified               INTEGER,
  farrowing_notes         TEXT NOT NULL DEFAULT '',
  farrowed_by_role        TEXT CHECK (farrowed_by_role IN ('Owner', 'Caretaker')),
  farrowed_by_user_id     TEXT REFERENCES users(uid) ON DELETE SET NULL,
  farrowed_by_name        TEXT,
  -- Who records THIS pregnancy's farrowing: NULL = the Owner; a caretaker id
  -- = handed over on the gestation card (2026-10-13 farrowing hand-over).
  farrowing_caretaker_id  TEXT REFERENCES caretakers(id) ON DELETE SET NULL,
  -- The day her litter was weaned (2026-10-17 weaning): one cycle at a time —
  -- she's bred again only after it (or 37 days after farrowing).
  weaned_on               DATE,
  -- Why her litter ended that day (2026-10-17): weaned / died / fostered;
  -- gone = all left her early, sold or moved (2026-10-27).
  litter_end_reason       TEXT CHECK (litter_end_reason IN ('weaned', 'died', 'fostered', 'gone')),
  -- How it ended, in more detail (2026-10-26): how many weaned; taken from
  -- her — where to (bottle / another sow here / another farm / with her) and
  -- why; the other sow's id + tag (kept as text so the history survives).
  weaned_count            INTEGER CHECK (weaned_count IS NULL OR weaned_count BETWEEN 0 AND 99),
  litter_taken_to         TEXT CHECK (litter_taken_to IN ('bottle', 'sow', 'farm', 'with-her')),
  litter_taken_sow_id     TEXT,
  litter_taken_sow_tag    TEXT,
  -- All died (2026-10-27): crushed / diarrhea / sick / weak / cold / other;
  -- gone early: sold / to-sow / bottle / other.
  litter_end_why          TEXT CHECK (litter_end_why IN ('no-milk', 'sick', 'sow-died', 'crushing', 'weak', 'other',
                            'crushed', 'diarrhea', 'cold', 'sold', 'to-sow', 'bottle')),
  -- What the farmer typed (2026-10-27): the "Other" reason, or the Gone early note.
  litter_end_note         TEXT CHECK (litter_end_note IS NULL OR char_length(litter_end_note) <= 120),
  -- Her pen moves in this cycle (2026-11-08): to the farrowing pen and back.
  pen_before_move         TEXT,
  pen_moved_to            TEXT,
  pen_moved_on            DATE,
  pen_before_back         TEXT,
  pen_back_to             TEXT,
  pen_back_on             DATE,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Behavior-preserving: only checked once a litter has actually been
  -- recorded (total_born IS NULL covers every breeding that hasn't
  -- farrowed yet).
  CONSTRAINT chk_litter_sum CHECK (
    total_born IS NULL OR (born_alive + stillborn + mummified = total_born)
  ),
  CONSTRAINT chk_weaned_after_farrowing CHECK (
    weaned_on IS NULL OR (farrowing_date IS NOT NULL AND weaned_on >= farrowing_date)
  )
);

-- Required behavior-preserving constraint: a sow can have at most one
-- non-completed ("active") breeding at a time, matching the app's existing
-- single-active-breeding business rule.
CREATE UNIQUE INDEX uq_one_active_breeding_per_sow ON breedings(sow_id) WHERE NOT completed;
CREATE INDEX idx_breedings_farm ON breedings(farm_id);
CREATE INDEX idx_breedings_sow ON breedings(sow_id);

-- ============================================================================
-- 7. tasks
-- ============================================================================
CREATE TABLE tasks (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id          TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  owner_id         TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  sow_id           TEXT REFERENCES sows(id) ON DELETE SET NULL,
  assigned_to      TEXT REFERENCES caretakers(id) ON DELETE SET NULL,
  created_by       TEXT REFERENCES users(uid) ON DELETE SET NULL,
  completed_by     TEXT REFERENCES users(uid) ON DELETE SET NULL,
  title            TEXT NOT NULL,
  description      TEXT NOT NULL DEFAULT '',
  category         TEXT NOT NULL DEFAULT 'general'
                     CHECK (category IN ('general', 'feeding', 'cleaning', 'health-monitoring', 'farrowing', 'assisted-farrowing')),
  due_date         DATE NOT NULL,
  -- Kept TEXT per decision #2: preserves the existing "HH:mm" API/data shape
  -- exactly. No TIME conversion in this first migration.
  due_time         TEXT NOT NULL DEFAULT '09:00',
  completed        BOOLEAN NOT NULL DEFAULT false,
  -- Changed from DATE to TIMESTAMPTZ: completed-task/history lists must sort
  -- by exact completion time, and multiple tasks completed on the same
  -- calendar day need a real order between them (a DATE column can't express
  -- that — see completeTask/completeMyTask, which now write now() instead of
  -- a date-only string). Existing rows were migrated in place via
  -- `ALTER TABLE tasks ALTER COLUMN completed_at TYPE TIMESTAMPTZ USING
  -- completed_at::timestamptz` — pre-migration completions only ever had a
  -- date, so they now read as midnight UTC of that date; their relative
  -- same-day order couldn't be recovered (the original time was never
  -- captured) and may still tie among themselves, but every completion from
  -- this point forward carries a real distinguishing timestamp.
  completed_at     TIMESTAMPTZ,
  completion_notes TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Added 2026-10-08 (migrations/2026-10-08-health-assessment-tasks.sql):
-- explicit task subtype. 'health_assessment' = a Health Monitoring task whose
-- completion IS a Health Risk Assessment of its related sow (the caretaker
-- completes it by submitting the assessment, never by ticking it). NULL =
-- an ordinary task.
ALTER TABLE tasks ADD COLUMN action TEXT;
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_action CHECK (action IS NULL OR action = 'health_assessment');

CREATE INDEX idx_tasks_farm ON tasks(farm_id);
CREATE INDEX idx_tasks_sow ON tasks(sow_id);
CREATE INDEX idx_tasks_assigned ON tasks(assigned_to);
CREATE INDEX idx_tasks_farm_completed ON tasks(farm_id, completed);

-- ============================================================================
-- 8. health_assessments
-- ============================================================================
CREATE TABLE health_assessments (
  id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id            TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  owner_id           TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  -- NULL only for an Open-stage assessment of a never-bred sow (2026-10-12).
  breeding_id        TEXT REFERENCES breedings(id) ON DELETE RESTRICT,
  sow_id             TEXT NOT NULL REFERENCES sows(id) ON DELETE RESTRICT,
  -- submitted_by is NOT NULL + RESTRICT (not SET NULL): SET NULL on a
  -- NOT NULL column is self-contradictory. No delete-user feature exists
  -- anywhere in the app, so RESTRICT is the safe, non-contradictory choice
  -- (fixed during schema review from an earlier, invalid SET NULL draft).
  submitted_by       TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  sow_number         TEXT NOT NULL,
  submitted_by_name  TEXT NOT NULL,
  assessment_date    DATE NOT NULL,
  gestation_day      INTEGER NOT NULL,
  appetite           TEXT NOT NULL CHECK (appetite IN ('normal', 'reduced', 'no-appetite')),
  activity_level     TEXT NOT NULL CHECK (activity_level IN ('normal', 'less-active', 'very-inactive')),
  movement           TEXT NOT NULL CHECK (movement IN ('normal', 'difficulty-walking', 'cannot-stand')),
  -- v1 only (NULL on v2 rows, which use body_signs / pregnancy_signs instead).
  physical_condition TEXT CHECK (physical_condition IN ('no-concern', 'swelling', 'wound-or-injury')),
  behavior           TEXT NOT NULL CHECK (behavior IN ('normal', 'unusual', 'restless', 'isolating', 'aggressive')),
  other_signs        TEXT CHECK (other_signs IN ('none', 'unusual-discharge', 'other-concern')),
  -- Health Assessment v2 (2026-10-12): 1 = the original six questions,
  -- 2 = the stage-aware checklist below.
  form_version       SMALLINT NOT NULL DEFAULT 1,
  -- Her stage when assessed (NULL on v1 rows: derived from the cycle).
  stage              TEXT CHECK (stage IS NULL OR stage IN ('gestation', 'lactating', 'open', 'bred')),
  water_intake       TEXT CHECK (water_intake IS NULL OR water_intake IN ('normal', 'less', 'unsure')),
  breathing          TEXT[] NOT NULL DEFAULT '{}',
  body_condition     TEXT CHECK (body_condition IS NULL OR body_condition IN ('thin', 'good', 'fat')),
  body_signs         TEXT[] NOT NULL DEFAULT '{}',
  pregnancy_signs    TEXT[] NOT NULL DEFAULT '{}',
  udder_signs        TEXT[] NOT NULL DEFAULT '{}',
  manure             TEXT CHECK (manure IS NULL OR manure IN ('normal', 'hard', 'watery', 'bloody')),
  -- Optional, °C.
  temperature_c      NUMERIC(4, 1) CHECK (temperature_c IS NULL OR temperature_c BETWEEN 35 AND 43),
  -- The same warning sign as at her previous check (raised one level).
  not_improving      BOOLEAN NOT NULL DEFAULT false,
  notes              TEXT NOT NULL DEFAULT '',
  -- Optional follow-up, added/edited from View Assessment; '' until then
  -- (shown as "Not recorded yet").
  action_taken       TEXT NOT NULL DEFAULT '',
  action_taken_by    TEXT NOT NULL DEFAULT '',
  -- The account that saved Action Taken (2026-10-12; NULL for older rows).
  action_taken_by_uid TEXT,
  -- When Action Taken was last saved; NULL if never (or before this column).
  action_taken_at    TIMESTAMPTZ,
  -- TEXT[], not JSONB: photos is an array of plain base64 strings, the same
  -- shape as risk_indicators below — not an array of objects.
  photos             TEXT[] NOT NULL DEFAULT '{}',
  risk_level         TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high')),
  risk_indicators    TEXT[] NOT NULL DEFAULT '{}',
  recommendation     TEXT NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Added 2026-10-08. Undo is CURRENT STATE only: an undone assessment is no
  -- longer the sow's current assessment (current-state reads filter
  -- undone_at IS NULL) but the row is kept for history.
  undone_at          TIMESTAMPTZ,
  undone_by          TEXT REFERENCES users(uid) ON DELETE RESTRICT,
  undone_by_name     TEXT,
  -- Added 2026-10-08. The Health Assessment task this assessment completed
  -- (tasks.action = 'health_assessment'). SET NULL: deleting a task never
  -- deletes health data.
  task_id            TEXT REFERENCES tasks(id) ON DELETE SET NULL
);

CREATE INDEX idx_assessments_task ON health_assessments(task_id);
CREATE INDEX idx_assessments_farm ON health_assessments(farm_id);
CREATE INDEX idx_assessments_breeding ON health_assessments(breeding_id);
CREATE INDEX idx_assessments_sow ON health_assessments(sow_id);
CREATE INDEX idx_assessments_farm_risk ON health_assessments(farm_id, risk_level);

-- ============================================================================
-- 9. notifications
-- ============================================================================
-- Guided pregnancy check (2026-10-12): heat checks / scans for a breeding
-- waiting for its pregnancy check; attempt_date = the breeding date of the
-- attempt it belongs to. A check never changes pregnancy_status.
CREATE TABLE pregnancy_checks (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id          TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  breeding_id      TEXT NOT NULL REFERENCES breedings(id) ON DELETE CASCADE,
  sow_id           TEXT NOT NULL REFERENCES sows(id) ON DELETE CASCADE,
  attempt_date     DATE NOT NULL,
  check_date       DATE NOT NULL,
  method           TEXT NOT NULL CHECK (method IN ('boar', 'back-pressure', 'back-pressure+boar', 'ultrasound')),
  result           TEXT NOT NULL CHECK (result IN ('heat', 'no-heat', 'pregnant', 'not-pregnant')),
  notes            TEXT NOT NULL DEFAULT '',
  checked_by_uid   TEXT REFERENCES users(uid) ON DELETE SET NULL,
  checked_by_role  TEXT NOT NULL CHECK (checked_by_role IN ('Owner', 'Caretaker')),
  checked_by_name  TEXT NOT NULL DEFAULT '',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_pregnancy_checks_breeding ON pregnancy_checks (breeding_id);
CREATE INDEX idx_pregnancy_checks_farm ON pregnancy_checks (farm_id);

CREATE TABLE notifications (
  id                    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  -- event_key is UNIQUE but nullable: Postgres UNIQUE allows any number of
  -- NULLs (they never collide), which exactly matches the existing
  -- Firestore idempotent-create pattern (doc-id-as-eventKey for recurring
  -- notification types; no eventKey at all for one-shot types).
  event_key             TEXT UNIQUE,
  -- Kept in sync with the live ALTER TABLE ... ADD CONSTRAINT applied when
  -- each new type shipped — update this list in the same change that adds a
  -- new notification type anywhere in the app, not after the fact.
  type                  TEXT NOT NULL CHECK (type IN (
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
                           -- Present on the live constraint from a superseded
                           -- 2026-10-08 request-system migration; not emitted
                           -- by the current app.
                           'healthAssessmentRequested', 'healthAssessmentRequestCompleted', 'healthAssessmentUndone',
                           -- 2026-10-11 Caretaker Care Planning.
                           'careUpdatedByCaretaker', 'carePlanningChanged',
                           -- 2026-10-12 Guided pregnancy check.
                           'heatCheckDue', 'secondHeatCheckDue', 'heatCheckRecorded',
                           'heatCheckLastDay', 'pregnancyConfirmedByCaretaker', 'breedingUnsuccessfulByCaretaker',
                           'pregnancyDecisionChanged',
                           -- 2026-10-13 Farrowing hand-over.
                           'farrowingHandedOver', 'farrowingTakenBack',
                           -- 2026-10-14 Reminders for the Owner's own care plans.
                           'careDue', 'careOverdue',
                           -- 2026-10-15 Decide her pregnancy.
                           'pregnancyDecisionDue',
                           -- 2026-10-19 A caretaker's note on a task they finished.
                           'taskNoteAdded', 'litterEndRecorded'
                         )),
  farm_id               TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  -- owner_id / caretaker_id: deliberately nullable, no CHECK requiring one of
  -- them to be set (the optional "chk_recipient" hardening constraint from
  -- the schema review is intentionally OMITTED per decision #4 — not
  -- required to preserve current 1:1 behavior).
  owner_id              TEXT REFERENCES users(uid) ON DELETE CASCADE,
  -- ON DELETE SET NULL (not CASCADE): removing a caretaker relationship must
  -- not destroy that Caretaker's own notification history, including the
  -- removedFromFarm notification it's about to send them (see
  -- caretakerController.js's removeCaretaker) — that notification is created
  -- with caretaker_id NULL to begin with (the row is already gone by the
  -- time it's inserted) and is instead addressed via recipient_uid below.
  caretaker_id          TEXT REFERENCES caretakers(id) ON DELETE SET NULL,
  -- Server-set only (never client input), populated ONLY on removedFromFarm:
  -- the removed Caretaker's own verified Firebase uid, so GET
  -- /api/notifications/mine can still find it after their caretakers row no
  -- longer exists for the usual caretaker_id-based lookup. NULL for every
  -- other notification type/row.
  recipient_uid         TEXT,
  sow_id                TEXT REFERENCES sows(id) ON DELETE SET NULL,
  breeding_id           TEXT REFERENCES breedings(id) ON DELETE SET NULL,
  task_id               TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  health_assessment_id  TEXT REFERENCES health_assessments(id) ON DELETE SET NULL,
  data                  JSONB NOT NULL DEFAULT '{}',
  read                  BOOLEAN NOT NULL DEFAULT false,
  read_at               TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_owner ON notifications(owner_id);
CREATE INDEX idx_notifications_caretaker ON notifications(caretaker_id);
CREATE INDEX idx_notifications_farm ON notifications(farm_id);
CREATE INDEX idx_notifications_recipient_uid ON notifications(recipient_uid);

-- ============================================================================
-- 10. vaccination_records
-- ============================================================================
-- Vaccination & Medication (Health tab #2). Added post-initial-migration —
-- applied directly against the live Neon database (not part of the original
-- Firestore migration package), following this file's existing house style.
--
-- Ported from the Figma Make prototype's client-only `VaxRecord` model
-- (localStorage), made real and farm-scoped:
--   - breeding_id is nullable, but ONLY for type = 'sow' records (see
--     chk_vax_breeding_required_for_piglet below) — revised from an
--     initial NOT NULL draft after inspecting the live sow/breeding data:
--     7 of 13 active sows (54%) have never had a single breeding record, so
--     requiring a cycle would make Vaccination & Medication unreachable for
--     over half the herd (routine herd-health practices — core vaccines,
--     deworming — apply to gilts pre-breeding and to "Open" sows between
--     cycles, independent of any gestation). A `type = 'piglet'` record has
--     no such case: a litter only exists as a breedings row's own
--     farrowing_date/born_alive/etc. (no separate litters table), so it
--     always needs a breeding_id to belong to.
--   - sow_id is denormalized alongside breeding_id (not derivable from it
--     alone without a join, and required even when breeding_id is NULL) —
--     same shape/reasoning as health_assessments.sow_id.
--   - completed_by is a plain TEXT label (not a users FK), matching
--     health_assessments.action_taken_by: the Figma UI lets this be
--     freely edited/typed, not strictly "the acting account".
--   - updated_at is new (not in the Figma type) — added only for the same
--     auditability every other table here already has.
CREATE TABLE vaccination_records (
  id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id           TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  owner_id          TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  sow_id            TEXT NOT NULL REFERENCES sows(id) ON DELETE RESTRICT,
  breeding_id       TEXT REFERENCES breedings(id) ON DELETE RESTRICT,
  type              TEXT NOT NULL CHECK (type IN ('sow', 'piglet')),
  name              TEXT NOT NULL,
  category          TEXT NOT NULL CHECK (category IN ('vaccine', 'medication', 'practice')),
  notes             TEXT NOT NULL DEFAULT '',
  -- Timeline column key (e.g. "2w-bf", "d14") for records created from a
  -- timeline slot; NULL for a custom/no-timing entry.
  timing_key        TEXT,
  scheduled_date    DATE,
  completed         BOOLEAN NOT NULL DEFAULT false,
  completed_date    DATE,
  completed_by      TEXT,
  completion_notes  TEXT,
  is_ad_hoc         BOOLEAN NOT NULL DEFAULT false,
  -- Never done, and not needed any more — why (2026-10-29): pregnancy-lost,
  -- sow-archived, sow-died, piglets-sold, piglets-gone, piglets-died,
  -- no-piglets, foster-litter. Kept in her history (never deleted).
  not_needed_reason TEXT CONSTRAINT chk_vax_not_needed_reason CHECK (
    not_needed_reason IS NULL OR (NOT completed AND not_needed_reason IN (
      'pregnancy-lost', 'sow-archived', 'sow-died', 'piglets-sold',
      'piglets-gone', 'piglets-died', 'no-piglets', 'foster-litter'))),
  -- Who added it / who marked it done (NULL created_by_uid = the Owner's,
  -- from before 2026-10-11). Only the completer or the Owner may undo.
  created_by_uid    TEXT REFERENCES users(uid) ON DELETE SET NULL,
  completed_by_uid  TEXT REFERENCES users(uid) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- A completed record always carries when/who; an incomplete one never
  -- carries completion data — keeps the two states from drifting into an
  -- inconsistent half-completed row.
  CONSTRAINT chk_vax_completion CHECK (
    (completed AND completed_date IS NOT NULL)
    OR (NOT completed AND completed_date IS NULL AND completed_by IS NULL AND completion_notes IS NULL)
  ),
  -- A piglet-type record always belongs to the litter's breeding row; a
  -- sow-type record may stand alone (pre-breeding gilt / between cycles).
  CONSTRAINT chk_vax_breeding_required_for_piglet CHECK (
    breeding_id IS NOT NULL OR type = 'sow'
  )
);

CREATE INDEX idx_vax_records_farm ON vaccination_records(farm_id);
CREATE INDEX idx_vax_records_sow ON vaccination_records(sow_id);
-- Matches the Figma prototype's own primary read pattern exactly:
-- vaxRecords.filter(r => r.breedingId === X && r.type === "sow" | "piglet").
CREATE INDEX idx_vax_records_breeding_type ON vaccination_records(breeding_id, type);

-- Added 2026-10-11 (migrations/2026-10-11-vaccination-record-tasks.sql):
-- a Health Monitoring task can be linked to one planned record of its sow
-- (tasks.action = 'vaccination_record'). Completing / undoing either side
-- completes / undoes both; the task's due date follows the plan's date;
-- deleting the plan deletes its task. One task per plan.
ALTER TABLE tasks ADD COLUMN vaccination_record_id TEXT REFERENCES vaccination_records(id) ON DELETE CASCADE;
ALTER TABLE tasks DROP CONSTRAINT chk_tasks_action;
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_action
  CHECK (action IS NULL OR action IN ('health_assessment', 'vaccination_record'));
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_vaccination_record_link CHECK (
  (action = 'vaccination_record' AND vaccination_record_id IS NOT NULL)
  OR (action IS DISTINCT FROM 'vaccination_record' AND vaccination_record_id IS NULL)
);
CREATE UNIQUE INDEX uq_tasks_vaccination_record
  ON tasks(vaccination_record_id) WHERE vaccination_record_id IS NOT NULL;
-- Added 2026-10-11 (migrations/2026-10-11-vaccination-task-category.sql):
-- such a task uses its own category, 'vaccination' (enforced by the API).
ALTER TABLE tasks DROP CONSTRAINT tasks_category_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_category_check CHECK (
  category IN ('general', 'feeding', 'cleaning', 'health-monitoring', 'farrowing', 'assisted-farrowing', 'vaccination')
);

-- ============================================================================
-- 11. health_assessment_activities
-- ============================================================================
-- Append-only audit trail of health assessment actions (completed / updated
-- / undone), shown in the existing Condition History. task_id ties an entry
-- to the Health Assessment task it belonged to. Nothing in the app updates or
-- deletes these rows; Undo appends an 'undone' entry.
--
-- (The live database also still has a table health_assessment_requests and a
-- request_id column here, from a superseded 2026-10-08 request-system
-- migration. Both are unused by the app and intentionally not reproduced in
-- this file.)
CREATE TABLE health_assessment_activities (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  farm_id              TEXT NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  owner_id             TEXT NOT NULL REFERENCES users(uid) ON DELETE RESTRICT,
  sow_id               TEXT REFERENCES sows(id) ON DELETE CASCADE,
  health_assessment_id TEXT REFERENCES health_assessments(id) ON DELETE SET NULL,
  task_id              TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  caretaker_id         TEXT REFERENCES caretakers(id) ON DELETE SET NULL,
  actor_uid            TEXT NOT NULL,
  actor_name           TEXT NOT NULL DEFAULT '',
  -- 'action_updated': an edit that changed only Action Taken.
  action               TEXT NOT NULL CHECK (action IN ('completed', 'updated', 'action_updated', 'undone')),
  sow_number           TEXT NOT NULL DEFAULT '',
  risk_level           TEXT CHECK (risk_level IN ('low', 'medium', 'high')),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_haa_farm_created ON health_assessment_activities(farm_id, created_at DESC);
CREATE INDEX idx_haa_assessment ON health_assessment_activities(health_assessment_id);
CREATE INDEX idx_haa_task ON health_assessment_activities(task_id);

-- Added 2026-10-12 (migrations/2026-10-12-pregnancy-check-tasks.sql):
-- the Owner's "decide pregnancy" switch for caretakers, Heat Check tasks
-- (completed by recording the check), the task a check completed, and who
-- confirmed / marked a breeding unsuccessful.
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

-- ============================================================================
-- admin_actions — the Sow2Track team's action log (2026-10-19-admin.sql).
-- Every account help action: who, what, when, why. Rows are only ever added.
-- ============================================================================
CREATE TABLE admin_actions (
  id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  admin_uid     TEXT NOT NULL REFERENCES users(uid),
  target_uid    TEXT NOT NULL,
  action        TEXT NOT NULL CHECK (action IN (
                  'sendResetLink', 'signOutEverywhere', 'disable', 'enable', 'changeLoginEmail'
                )),
  details       JSONB NOT NULL DEFAULT '{}'::jsonb,
  reason        TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX admin_actions_target_idx ON admin_actions (target_uid, created_at DESC);
CREATE INDEX admin_actions_created_idx ON admin_actions (created_at DESC);
