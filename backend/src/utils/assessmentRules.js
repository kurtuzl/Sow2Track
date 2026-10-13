// Health Assessment v2 — the stage-aware checklist and its rules.
//
// Scope: Sow2Track records observable signs, flags warning signs with fixed
// rules and suggests monitoring or a veterinarian. It never diagnoses a
// disease, prescribes treatment or replaces a veterinary examination. The
// thresholds below are typical guidelines, to be reviewed with a vet.
//
// Mirrored for the live preview in web/src/lib/assessmentRules.ts and
// mobile/lib/core/assessment_rules.dart — keep the three in step.

// The checklist keeps only what the RRL supports and a caretaker can see on
// the daily feeding round, without tools: feeding behaviour, activity,
// locomotion (lameness), body condition, body lesions (incl. shoulder sores
// and vulva injuries) and behaviour (aggression, social) — plus one
// stage-only section. Water, manure, breathing and temperature were
// dropped (2026-10-12); assessments saved with them still show them.

// Single answers.
const V2_FIELDS = {
  appetite: ["normal", "reduced", "no-appetite"],
  activityLevel: ["normal", "less-active", "very-inactive"],
  movement: ["normal", "difficulty-walking", "cannot-stand"],
  bodyCondition: ["thin", "good", "fat"],
  behavior: ["normal", "restless", "isolating", "aggressive"],
};

// Multi-select lists ([] = none / normal).
const V2_LISTS = {
  bodySigns: ["swelling", "wound", "sores", "vulva-injury", "skin-redness"],
  // Signs of a pregnancy in trouble, as a farmer sees them.
  pregnancySigns: ["pus-discharge", "bleeding", "early-farrowing"],
  udderSigns: ["hard-hot-red", "refuses-nursing", "piglets-hungry", "bad-discharge"],
};

// Answers of the earlier checklist — no longer asked, still read from
// assessments saved with them.
const LEGACY_FIELDS = ["waterIntake", "manure", "breathing", "temperatureC"];

const STAGES = ["gestation", "lactating", "open", "bred"];

/** The stage-only section: pregnancy signs for a confirmed pregnancy, udder
 *  & nursing after farrowing, "After breeding" (pus-like discharge only)
 *  while she waits for her check — clear mucus after breeding can be
 *  normal, a pregnancy isn't confirmed yet; nothing when Open. Bred answers
 *  are kept in pregnancySigns. */
const stageListFor = (stage) =>
  stage === "gestation" || stage === "bred" ? "pregnancySigns" : stage === "lactating" ? "udderSigns" : null;
const AFTER_BREEDING_SIGNS = ["pus-discharge"];

// From about day 110 (of ~114) eating less, restlessness and straining can
// be the start of farrowing; on farrowing day and the next, eating less is
// common.
const NEAR_FARROWING_DAY = 110;
const EARLY_POSTPARTUM_LAST_DAY = 1;
const RAISED_TEMP_C = 39.5;
const FEVER_TEMP_C = 40.0;
// "Not improving" looks at her previous check from the last 14 days.
const NOT_IMPROVING_WINDOW_DAYS = 14;

// Every warning sign: its English label (stored in risk_indicators for any
// reader) and whether it alone means Needs Attention ("red") or Monitor.
const SIGNS = {
  "appetite.reduced": { label: "Eating less", red: false },
  "appetite.none": { label: "Not eating", red: true },
  "water.less": { label: "Drinking less", red: false },
  "activity.less": { label: "Less active than usual", red: false },
  "activity.weak": { label: "Weak / won't get up", red: true },
  "movement.limping": { label: "Limping", red: false },
  "movement.cannotStand": { label: "Can't stand", red: true },
  "breathing.coughing": { label: "Coughing", red: false },
  "breathing.heavy": { label: "Fast or heavy breathing", red: true },
  "body.thin": { label: "Thin", red: false },
  "body.fat": { label: "Too fat", red: false },
  "signs.swelling": { label: "Swelling or lump", red: false },
  "signs.wound": { label: "Wound or injury", red: false },
  "signs.skinRedness": { label: "Skin redness or spots", red: false },
  "signs.sores": { label: "Shoulder or body sores", red: false },
  "signs.vulvaInjury": { label: "Vulva injury or bite", red: false },
  "pregnancy.pusDischarge": { label: "Pus-like or bad-smelling discharge", red: false },
  "pregnancy.bleeding": { label: "Bleeding from the vulva", red: true },
  "pregnancy.earlyFarrowing": { label: "Early farrowing or abortion", red: true },
  // The earlier pregnancy options — still read from assessments saved with them.
  "pregnancy.discharge": { label: "Discharge", red: false },
  "pregnancy.bloodyDischarge": { label: "Bloody or bad-smelling discharge", red: true },
  "pregnancy.straining": { label: "Straining before due date", red: true },
  "pregnancy.abortion": { label: "Signs of abortion", red: true },
  "udder.hardHotRed": { label: "Udder hard, hot or red", red: true },
  "udder.refusesNursing": { label: "Won't let piglets nurse", red: false },
  "udder.pigletsHungry": { label: "Piglets look hungry or weak", red: false },
  "udder.badDischarge": { label: "Bad-smelling discharge", red: true },
  "manure.hard": { label: "Hard / dry manure", red: false },
  "manure.watery": { label: "Watery manure", red: false },
  "manure.bloody": { label: "Blood in manure", red: true },
  "behavior.restless": { label: "Restless", red: false },
  "behavior.isolating": { label: "Keeps to herself", red: false },
  "behavior.aggressive": { label: "Aggressive", red: false },
  "temp.raised": { label: "Temperature 39.5–39.9 °C", red: false },
  "temp.fever": { label: "Temperature 40 °C or higher", red: true },
  // v1 answers (the original six questions).
  "behavior.unusual": { label: "Unusual behavior", red: false },
  "other.discharge": { label: "Unusual discharge", red: true },
  "other.concern": { label: "Other concern noted", red: false },
};

const ANSWER_CODES = {
  appetite: { reduced: "appetite.reduced", "no-appetite": "appetite.none" },
  waterIntake: { less: "water.less" },
  activityLevel: { "less-active": "activity.less", "very-inactive": "activity.weak" },
  movement: { "difficulty-walking": "movement.limping", "cannot-stand": "movement.cannotStand" },
  bodyCondition: { thin: "body.thin", fat: "body.fat" },
  manure: { hard: "manure.hard", watery: "manure.watery", bloody: "manure.bloody" },
  behavior: {
    restless: "behavior.restless",
    isolating: "behavior.isolating",
    aggressive: "behavior.aggressive",
    unusual: "behavior.unusual",
  },
};
const LIST_CODES = {
  breathing: { coughing: "breathing.coughing", "heavy-breathing": "breathing.heavy" },
  bodySigns: {
    swelling: "signs.swelling",
    wound: "signs.wound",
    "skin-redness": "signs.skinRedness",
    sores: "signs.sores",
    "vulva-injury": "signs.vulvaInjury",
  },
  pregnancySigns: {
    "pus-discharge": "pregnancy.pusDischarge",
    bleeding: "pregnancy.bleeding",
    "early-farrowing": "pregnancy.earlyFarrowing",
    // earlier options
    discharge: "pregnancy.discharge",
    "bloody-discharge": "pregnancy.bloodyDischarge",
    straining: "pregnancy.straining",
    "abortion-signs": "pregnancy.abortion",
  },
  udderSigns: {
    "hard-hot-red": "udder.hardHotRed",
    "refuses-nursing": "udder.refusesNursing",
    "piglets-hungry": "udder.pigletsHungry",
    "bad-discharge": "udder.badDischarge",
  },
};

/** Pure: why this v2 answer set is invalid for `stage`, or null. Lists may
 *  only use their own options; the stage-only section only for its stage. */
const validateV2Answers = (answers, stage) => {
  if (!STAGES.includes(stage)) return "Unknown stage.";
  for (const [key, allowed] of Object.entries(V2_FIELDS)) {
    if (!allowed.includes(answers[key])) return `${key} must be one of: ${allowed.join(", ")}.`;
  }
  const own = stageListFor(stage);
  for (const [key, allowed] of Object.entries(V2_LISTS)) {
    const list = answers[key] ?? [];
    if (!Array.isArray(list) || list.some((v) => !allowed.includes(v))) {
      return `${key} must be a list of: ${allowed.join(", ")}.`;
    }
    if ((key === "pregnancySigns" || key === "udderSigns") && key !== own && list.length > 0) {
      return `${key} doesn't apply to this stage.`;
    }
    if (key === "pregnancySigns" && stage === "bred" && list.some((v) => !AFTER_BREEDING_SIGNS.includes(v))) {
      return `${key} must be a list of: ${AFTER_BREEDING_SIGNS.join(", ")} while she waits for her check.`;
    }
  }
  return null;
};

/** Pure: the warning-sign codes for a v2 answer set, in checklist order. */
const v2CodesFor = (answers) => {
  const codes = [];
  const push = (code) => code && !codes.includes(code) && codes.push(code);
  push(ANSWER_CODES.appetite[answers.appetite]);
  push(ANSWER_CODES.waterIntake[answers.waterIntake]);
  push(ANSWER_CODES.activityLevel[answers.activityLevel]);
  push(ANSWER_CODES.movement[answers.movement]);
  for (const v of answers.breathing ?? []) push(LIST_CODES.breathing[v]);
  push(ANSWER_CODES.bodyCondition[answers.bodyCondition]);
  for (const v of answers.bodySigns ?? []) push(LIST_CODES.bodySigns[v]);
  for (const v of answers.pregnancySigns ?? []) push(LIST_CODES.pregnancySigns[v]);
  for (const v of answers.udderSigns ?? []) push(LIST_CODES.udderSigns[v]);
  push(ANSWER_CODES.manure[answers.manure]);
  push(ANSWER_CODES.behavior[answers.behavior]);
  const t = answers.temperatureC;
  if (typeof t === "number") {
    if (t >= FEVER_TEMP_C) push("temp.fever");
    else if (t >= RAISED_TEMP_C) push("temp.raised");
  }
  return codes;
};

/** Pure: the warning-sign codes of an original (v1) answer set. */
const v1CodesFor = (row) => {
  const codes = [];
  const push = (code) => code && codes.push(code);
  push(ANSWER_CODES.appetite[row.appetite]);
  push(ANSWER_CODES.activityLevel[row.activity_level ?? row.activityLevel]);
  push(ANSWER_CODES.movement[row.movement]);
  const physical = row.physical_condition ?? row.physicalCondition;
  if (physical === "swelling") push("signs.swelling");
  if (physical === "wound-or-injury") push("signs.wound");
  if (row.behavior === "unusual") push("behavior.unusual");
  const other = row.other_signs ?? row.otherSigns;
  if (other === "unusual-discharge") push("other.discharge");
  if (other === "other-concern") push("other.concern");
  return codes;
};

/** Pure: is she close to farrowing / just farrowed (when eating less and
 *  restlessness can be normal)? */
const stageContext = ({ stage, gestationDay, daysAfterFarrowing }) => ({
  nearFarrowing: stage === "gestation" && Number(gestationDay) >= NEAR_FARROWING_DAY,
  earlyPostpartum:
    stage === "lactating" && daysAfterFarrowing !== null && daysAfterFarrowing !== undefined &&
    daysAfterFarrowing <= EARLY_POSTPARTUM_LAST_DAY,
});

/** Pure: signs that can be normal for her stage — listed, not counted. Not
 *  eating then counts as Monitor instead of Needs Attention. */
const softSignsFor = (codes, context) => {
  const soft = [];
  if (context.nearFarrowing) {
    // Straining or piglets coming from about day 110 is likely farrowing.
    for (const c of ["appetite.reduced", "behavior.restless", "pregnancy.earlyFarrowing", "pregnancy.straining"]) {
      if (codes.includes(c)) soft.push(c);
    }
  }
  if (context.earlyPostpartum && codes.includes("appetite.reduced")) soft.push("appetite.reduced");
  return soft;
};

/**
 * Pure: the v2 result.
 *  - Any red sign → Needs Attention (high).
 *  - 3+ Monitor signs together → Needs Attention.
 *  - 1–2 → Monitor (medium); none → Normal (low).
 *  - Not improving: a Monitor result with the same counted sign as her
 *    previous check (`previousCodes`) goes up to Needs Attention.
 */
const evaluateV2 = ({ answers, stage, gestationDay = 0, daysAfterFarrowing = null, previousCodes = [] }) => {
  const codes = v2CodesFor(answers);
  const context = stageContext({ stage, gestationDay, daysAfterFarrowing });
  const soft = softSignsFor(codes, context);
  const counted = codes.filter((c) => !soft.includes(c));
  // Not eating right around farrowing is watched, not an emergency.
  const isRed = (c) => SIGNS[c]?.red && !(c === "appetite.none" && (context.nearFarrowing || context.earlyPostpartum));
  const red = counted.filter(isRed);
  const watch = counted.filter((c) => !isRed(c));
  let riskLevel = red.length > 0 || watch.length >= 3 ? "high" : watch.length > 0 ? "medium" : "low";
  const repeated = counted.filter((c) => previousCodes.includes(c));
  const notImproving = repeated.length > 0;
  if (notImproving && riskLevel === "medium") riskLevel = "high";
  return {
    riskLevel,
    codes,
    softCodes: soft,
    notImproving,
    riskIndicators: codes.map((c) => SIGNS[c]?.label ?? c),
    ...context,
  };
};

// One short, practical tip per kind of sign — never a diagnosis or a drug.
const TIP_RULES = [
  ["tip.notImproving", (c, x) => x.notImproving],
  ["tip.nearFarrowing", (c, x) => x.nearFarrowing && x.softCodes.length > 0],
  ["tip.earlyPostpartum", (c, x) => x.earlyPostpartum && (c.includes("appetite.reduced") || c.includes("appetite.none"))],
  ["tip.pregnancyProblem", (c, x) =>
    ["pregnancy.bleeding", "pregnancy.bloodyDischarge", "pregnancy.abortion", "other.discharge"].some((s) => c.includes(s)) ||
    ["pregnancy.earlyFarrowing", "pregnancy.straining"].some((s) => c.includes(s) && !x.softCodes.includes(s))],
  ["tip.discharge", (c) => c.includes("pregnancy.pusDischarge") || c.includes("pregnancy.discharge")],
  ["tip.udder", (c) => c.some((s) => s.startsWith("udder."))],
  ["tip.cannotStand", (c) => c.includes("movement.cannotStand") || c.includes("activity.weak")],
  ["tip.breathing", (c) => c.some((s) => s.startsWith("breathing."))],
  ["tip.temperature", (c) => c.includes("temp.raised") || c.includes("temp.fever")],
  ["tip.feedWater", (c, x) =>
    (c.includes("appetite.none") || (c.includes("appetite.reduced") && !x.softCodes.includes("appetite.reduced")) ||
      c.includes("water.less"))],
  ["tip.footing", (c) => c.includes("movement.limping")],
  ["tip.wounds", (c) => c.includes("signs.wound") || c.includes("signs.sores") || c.includes("signs.vulvaInjury")],
  ["tip.skin", (c) => c.includes("signs.swelling") || c.includes("signs.skinRedness")],
  ["tip.bodyThin", (c) => c.includes("body.thin")],
  ["tip.bodyFat", (c) => c.includes("body.fat")],
  ["tip.manureHard", (c) => c.includes("manure.hard")],
  ["tip.manureWatery", (c) => c.includes("manure.watery") || c.includes("manure.bloody")],
  ["tip.bullying", (c) => c.includes("behavior.isolating") || c.includes("behavior.aggressive")],
];

/** Pure: the tips for a result (codes + stage context), most urgent first. */
const tipsFor = (codes, extra) => {
  const x = { softCodes: [], nearFarrowing: false, earlyPostpartum: false, notImproving: false, ...extra };
  return TIP_RULES.filter(([, applies]) => applies(codes, x)).map(([tip]) => tip);
};

// Stored in `recommendation` for any reader that shows plain text; the apps
// show a role-aware, translated suggestion built from the level and tips.
const RECOMMENDATIONS = {
  low: "No warning signs today. Continue regular care and make sure clean water is always available.",
  medium: "Watch her closely and check her again within 1–2 days. Get help if she gets worse or doesn't improve.",
  high: "Needs attention today. Get help from the farm owner or a veterinarian, keep her comfortable with clean water, and watch for changes.",
};

module.exports = {
  V2_FIELDS,
  V2_LISTS,
  LEGACY_FIELDS,
  STAGES,
  SIGNS,
  RECOMMENDATIONS,
  NEAR_FARROWING_DAY,
  NOT_IMPROVING_WINDOW_DAYS,
  stageListFor,
  validateV2Answers,
  v2CodesFor,
  v1CodesFor,
  stageContext,
  softSignsFor,
  evaluateV2,
  tipsFor,
};
