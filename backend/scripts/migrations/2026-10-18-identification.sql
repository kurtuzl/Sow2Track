-- ============================================================================
-- 2026-10-18 — How a sow / boar is identified, and where she is
-- ============================================================================
-- Run once against the live Neon database BEFORE starting the backend that
-- ships with this change. Idempotent: safe to re-run. Only adds columns —
-- existing sows and boars keep their ID with id_type NULL ("not set yet").
--
-- id_type — how the farm tells this animal apart: 'ear_tag' (tag number),
--   'ear_notch' (notch number) or 'name' (a name, and how she looks). The ID
--   itself stays in sows.tag_id / boars.boar_number, unique per farm.
-- looks   — how she looks (colour, spots…), only with id_type 'name'.
-- pen     — where she is now (Pen 3, Cage B2). Not an ID: it changes when
--   she moves.
-- ============================================================================

BEGIN;

ALTER TABLE sows ADD COLUMN IF NOT EXISTS id_type TEXT;
ALTER TABLE sows ADD COLUMN IF NOT EXISTS looks TEXT NOT NULL DEFAULT '';
ALTER TABLE sows ADD COLUMN IF NOT EXISTS pen TEXT NOT NULL DEFAULT '';
ALTER TABLE sows DROP CONSTRAINT IF EXISTS chk_sow_id_type;
ALTER TABLE sows ADD CONSTRAINT chk_sow_id_type CHECK (
  id_type IS NULL OR id_type IN ('ear_tag', 'ear_notch', 'name')
);

ALTER TABLE boars ADD COLUMN IF NOT EXISTS id_type TEXT;
ALTER TABLE boars ADD COLUMN IF NOT EXISTS looks TEXT NOT NULL DEFAULT '';
ALTER TABLE boars ADD COLUMN IF NOT EXISTS pen TEXT NOT NULL DEFAULT '';
ALTER TABLE boars DROP CONSTRAINT IF EXISTS chk_boar_id_type;
ALTER TABLE boars ADD CONSTRAINT chk_boar_id_type CHECK (
  id_type IS NULL OR id_type IN ('ear_tag', 'ear_notch', 'name')
);

COMMIT;
