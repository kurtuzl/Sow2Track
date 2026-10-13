-- Health Assessment v2 (2026-10-12): a realistic, stage-aware checklist for
-- every stage of the sow (In Gestation, After Farrowing, Open, Bred — waiting
-- for her pregnancy check), multi-select sign lists and an optional
-- temperature. Existing (v1) assessments keep their six answers and are read
-- exactly as before.
--
-- Additive only: no existing row is changed.

BEGIN;

-- Open-stage assessments of a never-bred sow have no cycle.
ALTER TABLE health_assessments ALTER COLUMN breeding_id DROP NOT NULL;

-- v2 replaces these two single answers with multi-select lists.
ALTER TABLE health_assessments ALTER COLUMN physical_condition DROP NOT NULL;
ALTER TABLE health_assessments ALTER COLUMN other_signs DROP NOT NULL;

-- Legs & walking: + "Can't stand".
ALTER TABLE health_assessments DROP CONSTRAINT IF EXISTS health_assessments_movement_check;
ALTER TABLE health_assessments ADD CONSTRAINT health_assessments_movement_check
  CHECK (movement IN ('normal', 'difficulty-walking', 'cannot-stand'));

-- Behavior: v1 'unusual', v2 restless / keeps to herself / aggressive.
ALTER TABLE health_assessments DROP CONSTRAINT IF EXISTS health_assessments_behavior_check;
ALTER TABLE health_assessments ADD CONSTRAINT health_assessments_behavior_check
  CHECK (behavior IN ('normal', 'unusual', 'restless', 'isolating', 'aggressive'));

ALTER TABLE health_assessments
  -- 1 = the original six questions; 2 = this checklist.
  ADD COLUMN IF NOT EXISTS form_version SMALLINT NOT NULL DEFAULT 1,
  -- Her stage when assessed (NULL for v1 rows: In Gestation / After Farrowing,
  -- derived from the cycle as before).
  ADD COLUMN IF NOT EXISTS stage TEXT
    CHECK (stage IS NULL OR stage IN ('gestation', 'lactating', 'open', 'bred')),
  ADD COLUMN IF NOT EXISTS water_intake TEXT
    CHECK (water_intake IS NULL OR water_intake IN ('normal', 'less', 'unsure')),
  ADD COLUMN IF NOT EXISTS breathing TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS body_condition TEXT
    CHECK (body_condition IS NULL OR body_condition IN ('thin', 'good', 'fat')),
  ADD COLUMN IF NOT EXISTS body_signs TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pregnancy_signs TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS udder_signs TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS manure TEXT
    CHECK (manure IS NULL OR manure IN ('normal', 'hard', 'watery', 'bloody')),
  -- Optional, °C.
  ADD COLUMN IF NOT EXISTS temperature_c NUMERIC(4, 1)
    CHECK (temperature_c IS NULL OR temperature_c BETWEEN 35 AND 43),
  -- The same warning sign as at her previous check (raised one level).
  ADD COLUMN IF NOT EXISTS not_improving BOOLEAN NOT NULL DEFAULT false;

-- "Her latest assessment" and Open-stage history are per sow.
CREATE INDEX IF NOT EXISTS idx_assessments_sow ON health_assessments(sow_id);

COMMIT;
