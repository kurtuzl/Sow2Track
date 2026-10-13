// "Use last cycle's plan": what the Owner planned for a sow's last farrowed
// cycle, offered again (re-dated) when she is pregnant again. Pure rules plus
// the two Owner endpoints (pool/lifecycle stubbed — no database).

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  listPreviousPlans,
  applyPreviousPlan,
  previousPlans,
  lifecycle,
} = require("../src/controllers/vaccinationRecordController");
const { previousPlanSuggestions, carryOverDateOf, addDays } = require("../src/utils/vaccinationRules");
const { manilaToday } = require("../src/utils/gestation");

const TODAY = "2026-10-13";
const EFD = "2027-01-24"; // expected farrowing of the new pregnancy

const plan = (over = {}) => ({
  type: "sow",
  name: "E. coli Vaccine",
  category: "vaccine",
  notes: "",
  timingKey: "2w-bf",
  isAdHoc: false,
  ...over,
});

// ── carryOverDateOf ──────────────────────────────────────────────────────

test("carryOverDateOf — before farrowing: the column date on the new cycle", () => {
  assert.equal(carryOverDateOf("sow", "2w-bf", EFD, TODAY), addDays(EFD, -14));
});

test("carryOverDateOf — farrowing day / after farrowing / piglets: no date yet (set when she farrows)", () => {
  assert.equal(carryOverDateOf("sow", "farrowing", EFD, TODAY), null);
  assert.equal(carryOverDateOf("sow", "1w-af", EFD, TODAY), null);
  assert.equal(carryOverDateOf("piglet", "d3", EFD, TODAY), null);
});

test("carryOverDateOf — column date passed but window open: today; window passed: can't be planned", () => {
  const efd = addDays(TODAY, 12); // 2w-bf window = efd-14 .. efd-11 → today is inside it
  assert.equal(carryOverDateOf("sow", "2w-bf", efd, TODAY), TODAY);
  assert.equal(carryOverDateOf("sow", "4w-bf", efd, TODAY), undefined);
});

// ── previousPlanSuggestions ──────────────────────────────────────────────

test("suggestions — what was on her timeline: planned or recorded as done; no other care, no pen move", () => {
  const items = previousPlanSuggestions(
    [
      plan(),
      plan({ name: "Iron", category: "medication", timingKey: "d3", type: "piglet" }),
      // Recorded as done on a slot (e.g. a recommendation given) — counts.
      plan({ name: "Mycoplasma Vaccine", timingKey: "3w-bf", isAdHoc: true }),
      // "Other care" given off the timeline (no slot) — doesn't.
      plan({ name: "Given when sick", isAdHoc: true, timingKey: null }),
      plan({ name: "Transfer to Farrowing Pen", category: "practice", timingKey: "7d-bf" }),
      plan({ name: "No slot", timingKey: null }),
    ],
    [],
    EFD,
    TODAY
  );
  assert.deepEqual(
    items.map((i) => [i.type, i.name, i.timingKey, i.scheduledDate]),
    [
      ["sow", "Mycoplasma Vaccine", "3w-bf", addDays(EFD, -21)],
      ["sow", "E. coli Vaccine", "2w-bf", addDays(EFD, -14)],
      ["piglet", "Iron", "d3", null],
    ]
  );
});

test("suggestions — sow plans first in timeline order, then piglets; duplicates once", () => {
  const items = previousPlanSuggestions(
    [
      plan({ type: "piglet", name: "Castration", category: "practice", timingKey: "d7" }),
      plan({ name: "Antibiotic Injection", category: "medication", timingKey: "farrowing" }),
      plan({ name: "PRRS", timingKey: "4w-bf" }),
      plan({ name: "prrs ", timingKey: "4w-bf" }),
    ],
    [],
    EFD,
    TODAY
  );
  assert.deepEqual(
    items.map((i) => i.name),
    ["PRRS", "Antibiotic Injection", "Castration"]
  );
});

test("suggestions — nothing once this cycle has a plan of its own (the automatic pen move doesn't count)", () => {
  const prev = [plan()];
  assert.equal(
    previousPlanSuggestions(prev, [plan({ name: "Transfer to Farrowing Pen", category: "practice", timingKey: "7d-bf" })], EFD, TODAY).length,
    1
  );
  assert.equal(previousPlanSuggestions(prev, [plan({ name: "Something else", timingKey: "3w-bf" })], EFD, TODAY).length, 0);
  // Other care given off the timeline isn't planning.
  assert.equal(previousPlanSuggestions(prev, [plan({ name: "Given", isAdHoc: true, timingKey: null })], EFD, TODAY).length, 1);
});

test("suggestions — slots whose window has passed are left out", () => {
  const efd = addDays(TODAY, 12);
  const items = previousPlanSuggestions([plan({ timingKey: "4w-bf" }), plan({ name: "Iron", timingKey: "1w-af" })], [], efd, TODAY);
  assert.deepEqual(items.map((i) => i.name), ["Iron"]);
});

// ── Endpoints ────────────────────────────────────────────────────────────

const REQ = { farmId: "farm-1", user: { uid: "owner-1" }, userProfile: { displayName: "Kurt", role: "Owner" } };
const makeRes = () => ({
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
});

const FUTURE_EFD = addDays(manilaToday(), 60);
const PAIR = {
  breeding_id: "b2",
  sow_id: "s1",
  expected_farrowing_date: FUTURE_EFD,
  previous_breeding_id: "b1",
  previous_farrowing_date: "2026-05-01",
};
const row = (breedingId, over = {}) => ({
  breeding_id: breedingId,
  type: "sow",
  name: "E. coli Vaccine",
  category: "vaccine",
  notes: "2 ml",
  timing_key: "2w-bf",
  is_ad_hoc: false,
  ...over,
});

function stub({ pairs = [PAIR], records = [row("b1"), row("b1", { name: "Iron", type: "piglet", timing_key: "d3", category: "medication" })] } = {}) {
  const saved = { ...previousPlans, load: lifecycle.loadSowBreedings, query: pool.query };
  const inserts = [];
  previousPlans.loadPairs = async (_req, breedingId) => pairs.filter((p) => !breedingId || p.breeding_id === breedingId);
  previousPlans.loadRecords = async () => records;
  lifecycle.loadSowBreedings = async () => [
    { id: "b1", breeding_date: "2025-12-01", expected_farrowing_date: "2026-04-25", farrowing_date: "2026-05-01", pregnancy_status: "confirmed", completed: true },
    { id: "b2", breeding_date: addDays(FUTURE_EFD, -114), expected_farrowing_date: FUTURE_EFD, farrowing_date: null, pregnancy_status: "confirmed", completed: false },
  ];
  pool.query = async (sql, params) => {
    inserts.push(params);
    return {
      rows: [
        {
          id: `v${inserts.length}`,
          farm_id: params[0],
          owner_id: params[1],
          sow_id: params[2],
          breeding_id: params[3],
          type: params[4],
          name: params[5],
          category: params[6],
          notes: params[7],
          timing_key: params[8],
          scheduled_date: params[9],
          completed: false,
          completed_date: null,
          completed_by: null,
          completion_notes: null,
          is_ad_hoc: false,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ],
    };
  };
  return {
    inserts,
    restore() {
      Object.assign(previousPlans, { loadPairs: saved.loadPairs, loadRecords: saved.loadRecords });
      lifecycle.loadSowBreedings = saved.load;
      pool.query = saved.query;
    },
  };
}

test("GET previous-plans — each sow pregnant again with what was planned last cycle", async () => {
  const s = stub();
  try {
    const res = makeRes();
    await listPreviousPlans(REQ, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.plans.length, 1);
    const [p] = res.body.plans;
    assert.equal(p.breedingId, "b2");
    assert.equal(p.previousFarrowingDate, "2026-05-01");
    assert.deepEqual(
      p.items.map((i) => [i.name, i.scheduledDate, i.notes]),
      [
        ["E. coli Vaccine", addDays(FUTURE_EFD, -14), "2 ml"],
        ["Iron", null, "2 ml"],
      ]
    );
  } finally {
    s.restore();
  }
});

test("GET previous-plans — a sow already planned this cycle is left out", async () => {
  const s = stub({ records: [row("b1"), row("b2", { name: "PRRS", timing_key: "3w-bf" })] });
  try {
    const res = makeRes();
    await listPreviousPlans(REQ, res);
    assert.deepEqual(res.body.plans, []);
  } finally {
    s.restore();
  }
});

test("POST previous-plans/:id — plans only the ticked items, re-dated, on the current cycle", async () => {
  const s = stub();
  try {
    const res = makeRes();
    await applyPreviousPlan(
      { ...REQ, params: { breedingId: "b2" }, body: { items: [{ type: "sow", timingKey: "2w-bf", name: "E. coli Vaccine" }] } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.records.length, 1);
    assert.equal(res.body.skipped, 0);
    const [params] = s.inserts;
    assert.deepEqual(params.slice(0, 10), [
      "farm-1",
      "owner-1",
      "s1",
      "b2",
      "sow",
      "E. coli Vaccine",
      "vaccine",
      "2 ml",
      "2w-bf",
      addDays(FUTURE_EFD, -14),
    ]);
    assert.equal(params[15], "owner-1"); // created by the Owner
  } finally {
    s.restore();
  }
});

test("POST previous-plans/:id — an item that wasn't offered is never planned", async () => {
  const s = stub();
  try {
    const res = makeRes();
    await applyPreviousPlan(
      { ...REQ, params: { breedingId: "b2" }, body: { items: [{ type: "sow", timingKey: "2w-bf", name: "Made up" }] } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.records.length, 0);
    assert.equal(s.inserts.length, 0);
  } finally {
    s.restore();
  }
});

test("POST previous-plans/:id — nothing picked: 400; nothing to use: 404", async () => {
  const s = stub({ pairs: [] });
  try {
    const empty = makeRes();
    await applyPreviousPlan({ ...REQ, params: { breedingId: "b2" }, body: { items: [] } }, empty);
    assert.equal(empty.statusCode, 400);
    const none = makeRes();
    await applyPreviousPlan(
      { ...REQ, params: { breedingId: "b2" }, body: { items: [{ type: "sow", timingKey: "2w-bf", name: "E. coli Vaccine" }] } },
      none
    );
    assert.equal(none.statusCode, 404);
  } finally {
    s.restore();
  }
});
