// Health Assessment v2 — the stage-aware checklist, its rules, and every
// stage of the sow (In Gestation, After Farrowing, Open, Bred).

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  evaluateV2,
  validateV2Answers,
  tipsFor,
  v1CodesFor,
  stageListFor,
} = require("../src/utils/assessmentRules");
const { resolveAssessmentStage, stageLoader } = require("../src/utils/assessmentStage");
const {
  createAssessment,
  createMyAssessment,
  getAssessmentHistory,
  adviceForRow,
} = require("../src/controllers/healthAssessmentController");

// The strict checklist (RRL-supported): no water, manure, breathing or
// temperature.
const NORMAL = {
  appetite: "normal",
  activityLevel: "normal",
  movement: "normal",
  bodyCondition: "good",
  bodySigns: [],
  pregnancySigns: [],
  udderSigns: [],
  behavior: "normal",
};
const evalWith = (over, ctx = {}) => evaluateV2({ answers: { ...NORMAL, ...over }, stage: "gestation", gestationDay: 60, ...ctx });

// ── Rules ─────────────────────────────────────────────────────────────────

test("nothing noticed → Normal", () => {
  const r = evalWith({});
  assert.equal(r.riskLevel, "low");
  assert.deepEqual(r.codes, []);
});

test("one or two Monitor signs → Monitor; three → Needs Attention", () => {
  assert.equal(evalWith({ appetite: "reduced" }).riskLevel, "medium");
  assert.equal(evalWith({ appetite: "reduced", activityLevel: "less-active" }).riskLevel, "medium");
  assert.equal(evalWith({ appetite: "reduced", activityLevel: "less-active", bodyCondition: "thin" }).riskLevel, "high");
});

test("a warning sign alone → Needs Attention", () => {
  for (const over of [
    { movement: "cannot-stand" },
    { activityLevel: "very-inactive" },
    { appetite: "no-appetite" },
    { pregnancySigns: ["bleeding"] },
    { pregnancySigns: ["early-farrowing"] },
  ]) {
    assert.equal(evalWith(over).riskLevel, "high", JSON.stringify(over));
  }
  assert.equal(
    evaluateV2({ answers: { ...NORMAL, udderSigns: ["hard-hot-red"] }, stage: "lactating", daysAfterFarrowing: 5 }).riskLevel,
    "high"
  );
});

test("body signs from the RRL: shoulder or body sores, vulva injury or bite (Monitor)", () => {
  const r = evalWith({ bodySigns: ["sores", "vulva-injury"] });
  assert.deepEqual(r.codes, ["signs.sores", "signs.vulvaInjury"]);
  assert.deepEqual(r.riskIndicators, ["Shoulder or body sores", "Vulva injury or bite"]);
  assert.equal(r.riskLevel, "medium");
  assert.deepEqual(tipsFor(r.codes, r), ["tip.wounds"]);
});

test("an assessment saved with the dropped questions still shows them (codes and tips)", () => {
  const { codes, advice } = adviceForRow({
    form_version: 2, stage: "gestation", gestation_day: 50, appetite: "normal", activity_level: "normal",
    movement: "normal", behavior: "normal", water_intake: "less", breathing: ["coughing"], body_condition: "good",
    body_signs: [], pregnancy_signs: [], udder_signs: [], manure: "hard", temperature_c: "39.6",
  });
  assert.deepEqual(codes, ["water.less", "breathing.coughing", "manure.hard", "temp.raised"]);
  assert.deepEqual(advice.tips, ["tip.breathing", "tip.temperature", "tip.feedWater", "tip.manureHard"]);
});

test("close to farrowing (day 110+): eating less and restlessness are listed, not counted", () => {
  const r = evalWith({ appetite: "reduced", behavior: "restless" }, { gestationDay: 112 });
  assert.equal(r.riskLevel, "low");
  assert.equal(r.nearFarrowing, true);
  assert.deepEqual(r.softCodes, ["appetite.reduced", "behavior.restless"]);
  // Not eating then is Monitor, not an emergency.
  assert.equal(evalWith({ appetite: "no-appetite" }, { gestationDay: 112 }).riskLevel, "medium");
  // Earlier in pregnancy, not eating is a warning sign.
  assert.equal(evalWith({ appetite: "no-appetite" }, { gestationDay: 60 }).riskLevel, "high");
});

test("farrowing day and the next: eating less is common; not eating from day 2 is a warning sign", () => {
  const day = (d, appetite) =>
    evaluateV2({ answers: { ...NORMAL, appetite }, stage: "lactating", daysAfterFarrowing: d }).riskLevel;
  assert.equal(day(0, "reduced"), "low");
  assert.equal(day(1, "no-appetite"), "medium");
  assert.equal(day(3, "no-appetite"), "high");
});

test("not improving: the same Monitor sign as her last check goes up to Needs Attention", () => {
  const r = evalWith({ appetite: "reduced" }, { previousCodes: ["appetite.reduced"] });
  assert.equal(r.riskLevel, "high");
  assert.equal(r.notImproving, true);
  const other = evalWith({ appetite: "reduced" }, { previousCodes: ["manure.hard"] });
  assert.equal(other.riskLevel, "medium");
  assert.equal(other.notImproving, false);
});

test("answers are checked for her stage: pregnancy signs only while pregnant, udder only after farrowing", () => {
  assert.equal(validateV2Answers({ ...NORMAL }, "open"), null);
  assert.match(validateV2Answers({ ...NORMAL, pregnancySigns: ["pus-discharge"] }, "open"), /doesn't apply/);
  assert.match(validateV2Answers({ ...NORMAL, udderSigns: ["hard-hot-red"] }, "gestation"), /doesn't apply/);
  // Waiting for her check: only "After breeding" (pus-like discharge).
  assert.equal(validateV2Answers({ ...NORMAL, pregnancySigns: ["pus-discharge"] }, "bred"), null);
  assert.match(validateV2Answers({ ...NORMAL, pregnancySigns: ["bleeding"] }, "bred"), /waits for her check/);
  assert.equal(validateV2Answers({ ...NORMAL, pregnancySigns: ["pus-discharge"] }, "gestation"), null);
  // The earlier options aren't accepted any more.
  assert.match(validateV2Answers({ ...NORMAL, pregnancySigns: ["discharge"] }, "gestation"), /pregnancySigns/);
  assert.equal(stageListFor("bred"), "pregnancySigns");
  assert.match(validateV2Answers({ ...NORMAL, appetite: "maybe" }, "gestation"), /appetite/);
  assert.equal(stageListFor("lactating"), "udderSigns");
  assert.equal(stageListFor("open"), null);
});

test("tips: practical, per kind of sign — most urgent first", () => {
  const r = evalWith({ pregnancySigns: ["bleeding"], movement: "difficulty-walking" });
  assert.deepEqual(tipsFor(r.codes, r), ["tip.pregnancyProblem", "tip.footing"]);
  const near = evalWith({ appetite: "reduced" }, { gestationDay: 112 });
  assert.deepEqual(tipsFor(near.codes, near), ["tip.nearFarrowing"]);
});

test("the original six answers still map to sign codes (for translated labels and tips)", () => {
  assert.deepEqual(
    v1CodesFor({ appetite: "no-appetite", activity_level: "normal", movement: "difficulty-walking", physical_condition: "swelling", behavior: "unusual", other_signs: "unusual-discharge" }),
    ["appetite.none", "movement.limping", "signs.swelling", "behavior.unusual", "other.discharge"]
  );
});

// ── Stages ────────────────────────────────────────────────────────────────

const b = (id, over) => ({ id, breeding_date: "2026-06-01", completed: false, pregnancy_status: "confirmed", farrowing_date: null, ...over });

test("her stage and the cycle the assessment belongs to", () => {
  const today = "2026-10-12";
  assert.deepEqual(resolveAssessmentStage([b("b1")], today), { stage: "gestation", breeding: b("b1") });
  assert.equal(resolveAssessmentStage([b("b1", { pregnancy_status: "pending" })], today).stage, "bred");
  // Check said "not pregnant" (Needs Rebreeding): Open, filed under that breeding.
  const failed = resolveAssessmentStage([b("b1", { pregnancy_status: "unsuccessful" })], today);
  assert.equal(failed.stage, "open");
  assert.equal(failed.breeding.id, "b1");
  const farrowed = b("b1", { completed: true, farrowing_date: "2026-10-01" });
  assert.equal(resolveAssessmentStage([farrowed], today).stage, "lactating");
  // Weaned (past day 37): Open, still filed under her last cycle.
  const weaned = b("b1", { completed: true, farrowing_date: "2026-08-01" });
  assert.deepEqual(resolveAssessmentStage([weaned], today), { stage: "open", breeding: weaned });
  // Never bred: Open, no cycle.
  assert.deepEqual(resolveAssessmentStage([], today), { stage: "open", breeding: null });
});

// ── Create (v2) ───────────────────────────────────────────────────────────

function stubDb(routes) {
  const calls = [];
  const handle = async (sql, params) => {
    calls.push({ sql, params });
    for (const [re, resp] of routes) {
      if (re.test(sql)) return typeof resp === "function" ? resp(sql, params) : resp;
    }
    return { rows: [], rowCount: 0 };
  };
  pool.query = handle;
  pool.connect = async () => ({ query: handle, release: () => {} });
  return calls;
}
function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

const SOW = { id: "s1", farm_id: "farm-1", owner_id: "owner-1", tag_id: "AYUN", assigned_to: "c1", archived: false };
const OWNER_REQ = (body) => ({ farmId: "farm-1", user: { uid: "owner-1" }, userProfile: { displayName: "Kurt", role: "Owner" }, body });
// The INSERT echoes back the row the controller wrote.
const insertedRow = (_sql, p) => ({
  rows: [{
    id: "a9", farm_id: p[0], owner_id: p[1], breeding_id: p[2], sow_id: p[3], submitted_by: p[4], sow_number: p[5],
    submitted_by_name: p[6], assessment_date: p[7], gestation_day: p[8], appetite: p[9], activity_level: p[10],
    movement: p[11], behavior: p[12], notes: p[13], action_taken: p[14], photos: p[16], risk_level: p[17],
    risk_indicators: p[18], recommendation: p[19], task_id: p[20], form_version: 2, stage: p[22], water_intake: p[23],
    breathing: p[24], body_condition: p[25], body_signs: p[26], pregnancy_signs: p[27], udder_signs: p[28],
    manure: p[29], temperature_c: p[30], not_improving: p[31], created_at: new Date("2026-10-12T01:00:00Z"),
  }],
});

test("Owner assesses an Open (never-bred) sow: v2 row, no cycle, Needs Attention for a warning sign", async () => {
  stageLoader.loadSowBreedings = async () => [];
  const calls = stubDb([
    [/FROM sows WHERE id = \$1/, { rows: [SOW] }],
    [/INSERT INTO health_assessments/, insertedRow],
    [/./, { rows: [] }],
  ]);
  const res = makeRes();
  // A dropped question (temperature) sent by an old app is ignored.
  await createAssessment(OWNER_REQ({ formVersion: 2, sowId: "s1", ...NORMAL, movement: "cannot-stand", temperatureC: 39.7 }), res);
  assert.equal(res.statusCode, 201, JSON.stringify(res.body));
  const a = res.body.assessment;
  assert.equal(a.formVersion, 2);
  assert.equal(a.stage, "open");
  assert.equal(a.breedingId, null);
  assert.equal(a.riskLevel, "high");
  assert.deepEqual(a.indicatorCodes, ["movement.cannotStand"]);
  assert.deepEqual(a.advice.tips, ["tip.cannotStand"]);
  assert.equal(a.temperatureC, null);
  const insert = calls.find((c) => /INSERT INTO health_assessments/.test(c.sql));
  assert.equal(insert.params[22], "open");
  // No "sow's caretaker" any more — nobody else is told.
  assert.ok(!calls.some((c) => /INSERT INTO notifications/.test(c.sql) && c.params[0] === "healthAssessmentCreatedByOwner"));
});

test("a pregnancy sign can't be sent for an Open sow (400)", async () => {
  stageLoader.loadSowBreedings = async () => [];
  stubDb([[/FROM sows WHERE id = \$1/, { rows: [SOW] }]]);
  const res = makeRes();
  await createAssessment(OWNER_REQ({ formVersion: 2, sowId: "s1", ...NORMAL, pregnancySigns: ["pus-discharge"] }), res);
  assert.equal(res.statusCode, 400);
});

test("an archived sow can't be assessed (409); another farm's sow is not found (404)", async () => {
  stageLoader.loadSowBreedings = async () => [];
  stubDb([[/FROM sows WHERE id = \$1/, { rows: [{ ...SOW, archived: true }] }]]);
  let res = makeRes();
  await createAssessment(OWNER_REQ({ formVersion: 2, sowId: "s1", ...NORMAL }), res);
  assert.equal(res.statusCode, 409);
  stubDb([[/FROM sows WHERE id = \$1/, { rows: [{ ...SOW, farm_id: "farm-2" }] }]]);
  res = makeRes();
  await createAssessment(OWNER_REQ({ formVersion: 2, sowId: "s1", ...NORMAL }), res);
  assert.equal(res.statusCode, 404);
});

test("not improving: her check from the last 14 days had the same sign", async () => {
  stageLoader.loadSowBreedings = async () => [b("b1", { breeding_date: "2026-08-01" })];
  stubDb([
    [/FROM sows WHERE id = \$1/, { rows: [SOW] }],
    [/AND assessment_date >= /, { rows: [{ form_version: 2, appetite: "reduced", activity_level: "normal", movement: "normal", behavior: "normal", breathing: [], body_signs: [], pregnancy_signs: [], udder_signs: [] }] }],
    [/INSERT INTO health_assessments/, insertedRow],
    [/./, { rows: [] }],
  ]);
  const res = makeRes();
  await createAssessment(OWNER_REQ({ formVersion: 2, sowId: "s1", ...NORMAL, appetite: "reduced" }), res);
  assert.equal(res.statusCode, 201, JSON.stringify(res.body));
  assert.equal(res.body.assessment.stage, "gestation");
  assert.equal(res.body.assessment.breedingId, "b1");
  assert.equal(res.body.assessment.riskLevel, "high");
  assert.equal(res.body.assessment.notImproving, true);
  assert.equal(res.body.assessment.advice.tips[0], "tip.notImproving");
});

test("Caretaker assesses any sow of their farm after farrowing (udder section); another farm's sow is not found", async () => {
  stageLoader.loadSowBreedings = async () => [b("b1", { completed: true, farrowing_date: "2026-10-10" })];
  stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }],
    [/FROM sows WHERE id = \$1/, { rows: [SOW] }],
    [/INSERT INTO health_assessments/, insertedRow],
    [/./, { rows: [] }],
  ]);
  const req = (body) => ({ user: { uid: "ct-uid-1" }, userProfile: { displayName: "Kurtaker", role: "Caretaker" }, body });
  let res = makeRes();
  await createMyAssessment(req({ formVersion: 2, sowId: "s1", ...NORMAL, udderSigns: ["piglets-hungry"] }), res);
  assert.equal(res.statusCode, 201, JSON.stringify(res.body));
  assert.equal(res.body.assessment.stage, "lactating");
  assert.equal(res.body.assessment.riskLevel, "medium");

  stubDb([
    [/FROM caretakers WHERE caretaker_uid/, { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] }],
    [/FROM sows WHERE id = \$1/, { rows: [{ ...SOW, farm_id: "farm-2" }] }],
  ]);
  res = makeRes();
  await createMyAssessment(req({ formVersion: 2, sowId: "s1", ...NORMAL }), res);
  assert.equal(res.statusCode, 404);
});

test("History without a cycle: ?sowId= returns a never-bred sow's assessments", async () => {
  const calls = stubDb([
    [/SELECT farm_id, owner_id FROM sows/, { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }],
    [/./, { rows: [] }],
  ]);
  const res = makeRes();
  await getAssessmentHistory({ farmId: "farm-1", user: { uid: "owner-1" }, query: { sowId: "s1" } }, res);
  assert.equal(res.statusCode, 200);
  const q = calls.find((c) => /breeding_id IS NULL/.test(c.sql));
  assert.deepEqual(q.params, [null, "s1"]);
});

test("advice for an original (v1) assessment: codes and tips from its six answers", () => {
  const { codes, advice } = adviceForRow({
    form_version: 1, appetite: "reduced", activity_level: "normal", movement: "normal",
    physical_condition: "wound-or-injury", behavior: "normal", other_signs: "none", gestation_day: 40,
  });
  assert.deepEqual(codes, ["appetite.reduced", "signs.wound"]);
  assert.deepEqual(advice.tips, ["tip.feedWater", "tip.wounds"]);
});

test("pregnancy signs: pus-like discharge is Monitor (with its tip); early farrowing near day 110 is likely labour", () => {
  const pus = evalWith({ pregnancySigns: ["pus-discharge"] });
  assert.equal(pus.riskLevel, "medium");
  assert.deepEqual(pus.riskIndicators, ["Pus-like or bad-smelling discharge"]);
  assert.deepEqual(tipsFor(pus.codes, pus), ["tip.discharge"]);
  const early = evalWith({ pregnancySigns: ["early-farrowing"] }, { gestationDay: 60 });
  assert.equal(early.riskLevel, "high");
  assert.deepEqual(tipsFor(early.codes, early), ["tip.pregnancyProblem"]);
  const labour = evalWith({ pregnancySigns: ["early-farrowing"] }, { gestationDay: 112 });
  assert.equal(labour.riskLevel, "low");
  assert.deepEqual(labour.softCodes, ["pregnancy.earlyFarrowing"]);
});

test("an assessment saved with the earlier pregnancy options still shows them", () => {
  const { codes } = adviceForRow({
    form_version: 2, stage: "bred", gestation_day: 12, appetite: "normal", activity_level: "normal", movement: "normal",
    behavior: "normal", body_condition: "good", body_signs: [], pregnancy_signs: ["discharge"], udder_signs: [], breathing: [],
  });
  assert.deepEqual(codes, ["pregnancy.discharge"]);
});
