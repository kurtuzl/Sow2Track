// When and how a sow is assessed. Every active (not archived) sow can have a
// Health Assessment, at any stage; her stage decides which questions apply:
//   gestation — her confirmed pregnancy (In Gestation),
//   bred      — bred, waiting for her pregnancy check,
//   lactating — after farrowing, until weaning (the same 37-day window as the
//               vaccination planner, see vaccinationRules.sowStatusOf),
//   open      — weaned / not bred.
// The original (v1) form is still only for In Gestation / After Farrowing.

const { pool } = require("../config/postgres");
const { sowStatusOf } = require("./vaccinationRules");
const { manilaToday } = require("./gestation");

const NOT_ASSESSABLE_MESSAGE = "This sow is archived, so she can't be assessed.";
const V1_NOT_ASSESSABLE_MESSAGE =
  "Health assessments are for a sow in gestation, or after farrowing until weaning (37 days).";

// Loads a sow's breedings / archived flag — kept on an object so tests can
// stub it.
const stageLoader = {
  async loadSowBreedings(sowId) {
    const { rows } = await pool.query(
      `SELECT id, breeding_date::text AS breeding_date,
         expected_farrowing_date::text AS expected_farrowing_date,
         farrowing_date::text AS farrowing_date, pregnancy_status, completed,
         weaned_on::text AS weaned_on
       FROM breedings WHERE sow_id = $1`,
      [sowId]
    );
    return rows;
  },
  async loadSowArchived(sowId) {
    const { rows } = await pool.query(`SELECT archived FROM sows WHERE id = $1`, [sowId]);
    return rows[0] ? Boolean(rows[0].archived) : false;
  },
};

/** 'gestation' | 'lactating' when this breeding can be assessed with the
 *  original (v1) form, else null. An ongoing breeding needs a confirmed
 *  pregnancy; a finished one must be the sow's latest farrowing, still before
 *  weaning. */
const assessableStage = async (breeding, today = manilaToday()) => {
  if (!breeding) return null;
  if (!breeding.completed) return breeding.pregnancy_status === "confirmed" ? "gestation" : null;
  const state = sowStatusOf(await stageLoader.loadSowBreedings(breeding.sow_id), today);
  return state.status === "lactating" && state.breeding?.id === breeding.id ? "lactating" : null;
};

/** Pure: her stage now and the cycle an assessment belongs to — her ongoing
 *  breeding (In Gestation / Bred), her latest farrowing (After Farrowing), or
 *  her most recent breeding when Open (null for a never-bred sow). */
const resolveAssessmentStage = (breedings, today = manilaToday()) => {
  const list = Array.isArray(breedings) ? breedings : [];
  const state = sowStatusOf(list, today);
  if (state.status === "gestation") return { stage: "gestation", breeding: state.breeding };
  if (state.status === "lactating") return { stage: "lactating", breeding: state.breeding };
  // Waiting for her check; a check that said "not pregnant" (Needs
  // Rebreeding) makes her Open — the same as the Sow in Gestation page.
  if (state.breeding && !state.breeding.completed && state.breeding.pregnancy_status !== "unsuccessful") {
    return { stage: "bred", breeding: state.breeding };
  }
  const latest = [...list].sort((a, b) => String(b.breeding_date).localeCompare(String(a.breeding_date)))[0];
  return { stage: "open", breeding: latest ?? null };
};

/** Her stage now ('gestation' | 'lactating' | 'bred' | 'open'), or null when
 *  she can't be assessed (archived / no sow). */
const sowAssessableStage = async (sowId, today = manilaToday()) => {
  if (!sowId) return null;
  if (await stageLoader.loadSowArchived(sowId)) return null;
  return resolveAssessmentStage(await stageLoader.loadSowBreedings(sowId), today).stage;
};

module.exports = {
  NOT_ASSESSABLE_MESSAGE,
  V1_NOT_ASSESSABLE_MESSAGE,
  stageLoader,
  assessableStage,
  resolveAssessmentStage,
  sowAssessableStage,
};
