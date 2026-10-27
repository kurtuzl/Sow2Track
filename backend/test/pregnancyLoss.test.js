// Real-farm endings: a confirmed pregnancy that's lost before farrowing
// (kept as a failed breeding, not deleted), and a litter with no live
// piglets (no piglet care to give). Pool stubbed — no database.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { markPregnancyLost } = require("../src/controllers/breedingController");
const { attemptsWithLoss, endPregnancy, LOST_REASONS } = require("../src/utils/pregnancyLoss");
const { removePigletPlansIfNoLitter } = require("../src/utils/vaccinationRules");
const { manilaToday } = require("../src/utils/gestation");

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

const fakeExec = () => {
  const calls = [];
  return {
    calls,
    query: async (sql, params) => {
      calls.push({ sql, params });
      return { rows: [{ id: "b1" }] };
    },
  };
};

// ── Pure / helpers ───────────────────────────────────────────────────────

test("attemptsWithLoss — the latest attempt fails and keeps when/why; earlier ones untouched", () => {
  const before = [
    { date: "2026-05-01", boarId: "bo1", result: "unsuccessful" },
    { date: "2026-06-01", boarId: "bo2", result: "confirmed" },
  ];
  const after = attemptsWithLoss(before, "2026-07-20", "aborted");
  assert.deepEqual(after, [
    { date: "2026-05-01", boarId: "bo1", result: "unsuccessful" },
    { date: "2026-06-01", boarId: "bo2", result: "unsuccessful", lostDate: "2026-07-20", lostReason: "aborted" },
  ]);
  assert.equal(before[1].result, "confirmed"); // not mutated
});

test("endPregnancy — unsuccessful + loss kept, hand-over cleared, open plans kept as Not needed (done care kept)", async () => {
  const exec = fakeExec();
  await endPregnancy(
    exec,
    { id: "b1", breeding_attempts: [{ date: "2026-06-01", result: "confirmed" }] },
    { lostDate: "2026-07-20", lostReason: "returned-to-heat", decidedBy: { uid: "u", name: "Kurt", role: "Owner" } }
  );
  assert.match(exec.calls[0].sql, /pregnancy_status = 'unsuccessful'/);
  assert.match(exec.calls[0].sql, /farrowing_caretaker_id = NULL/);
  assert.deepEqual(JSON.parse(exec.calls[0].params[0])[0], {
    date: "2026-06-01",
    result: "unsuccessful",
    lostDate: "2026-07-20",
    lostReason: "returned-to-heat",
  });
  assert.match(exec.calls[1].sql, /UPDATE vaccination_records SET not_needed_reason = \$2/);
  assert.deepEqual(exec.calls[1].params.slice(0, 2), ["b1", "pregnancy-lost"]);
  // Their open caretaker tasks go.
  assert.match(exec.calls[2].sql, /DELETE FROM tasks WHERE vaccination_record_id = ANY/);

  // Archived while pregnant: "Not needed · sow archived".
  const archived = fakeExec();
  await endPregnancy(
    archived,
    { id: "b1", breeding_attempts: [] },
    { lostDate: "2026-07-20", lostReason: "sow-archived", decidedBy: { uid: "u", name: "Kurt", role: "Owner" } }
  );
  assert.equal(archived.calls[1].params[1], "sow-archived");
});

test("removePigletPlansIfNoLitter — 0 born alive: open piglet plans Not needed; fixed from 0: back", async () => {
  const none = fakeExec();
  await removePigletPlansIfNoLitter(none, "b1", 0);
  assert.match(none.calls[0].sql, /SET not_needed_reason = \$2/);
  assert.match(none.calls[0].sql, /NOT completed AND not_needed_reason IS NULL/);
  assert.deepEqual(none.calls[0].params, ["b1", "no-piglets", "piglet"]);

  const some = fakeExec();
  await removePigletPlansIfNoLitter(some, "b1", 3);
  assert.equal(some.calls.length, 1);
  assert.match(some.calls[0].sql, /SET not_needed_reason = NULL/);
  assert.deepEqual(some.calls[0].params, ["b1", ["no-piglets"], "piglet"]);
});

// ── POST /api/breedings/:id/lost ─────────────────────────────────────────

const CONFIRMED = {
  id: "b1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  sow_number: "BELLA",
  breeding_date: "2026-06-01",
  expected_farrowing_date: "2026-09-23",
  pregnancy_status: "confirmed",
  breeding_attempts: [{ date: "2026-06-01", boarId: "bo1", result: "confirmed" }],
  completed: false,
};

function stubDb(breeding, { assignedTo = null } = {}) {
  const poolCalls = [];
  const txCalls = [];
  pool.query = async (sql, params) => {
    poolCalls.push({ sql, params });
    if (/FROM breedings WHERE id/.test(sql)) return { rows: breeding ? [breeding] : [] };
    if (/SELECT assigned_to FROM sows/.test(sql)) return { rows: [{ assigned_to: assignedTo }] };
    return { rows: [] };
  };
  pool.connect = async () => ({
    query: async (sql, params) => {
      txCalls.push({ sql, params });
      if (/UPDATE breedings/.test(sql)) return { rows: [{ ...breeding, pregnancy_status: "unsuccessful" }] };
      return { rows: [] };
    },
    release: () => {},
  });
  return { poolCalls, txCalls };
}

test("lost — a confirmed pregnancy becomes a failed breeding (kept), sow open, plans Not needed", async () => {
  const { txCalls, poolCalls } = stubDb({ ...CONFIRMED, farrowing_caretaker_id: "c1" });
  const res = makeRes();
  await markPregnancyLost({ ...REQ, params: { id: "b1" }, body: { lostDate: "2026-07-20", reason: "returned-to-heat" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breeding.pregnancyStatus, "unsuccessful");
  assert.ok(txCalls.some((c) => /UPDATE breedings SET pregnancy_status = 'unsuccessful'/.test(c.sql)));
  assert.ok(txCalls.some((c) => /UPDATE vaccination_records SET not_needed_reason/.test(c.sql)));
  assert.ok(!txCalls.some((c) => /DELETE FROM vaccination_records/.test(c.sql)), "plans kept");
  assert.ok(txCalls.some((c) => /UPDATE sows SET status/.test(c.sql)));
  assert.ok(!txCalls.some((c) => /DELETE FROM breedings/.test(c.sql)), "never deleted");
  // The caretaker picked to farrow her hears about it.
  assert.ok(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql) && c.params.includes("c1")));
});

test("lost — only a confirmed, not-farrowed pregnancy", async () => {
  for (const breeding of [
    { ...CONFIRMED, pregnancy_status: "pending" },
    { ...CONFIRMED, completed: true },
  ]) {
    stubDb(breeding);
    const res = makeRes();
    await markPregnancyLost({ ...REQ, params: { id: "b1" }, body: { lostDate: "2026-07-20", reason: "aborted" } }, res);
    assert.equal(res.statusCode, 409);
  }
});

test("lost — reason must be one of the choices; date real, not before breeding, not future", async () => {
  const cases = [
    [{ lostDate: "2026-07-20", reason: "sow-archived" }, /reason must be one of/],
    [{ lostDate: "2026-07-20" }, /reason must be one of/],
    [{ lostDate: "2026-05-01", reason: "aborted" }, /before the breeding date/],
    [{ lostDate: "9999-01-01", reason: "aborted" }, /future/],
    [{ lostDate: "July 20", reason: "aborted" }, /real date/],
  ];
  for (const [body, message] of cases) {
    stubDb(CONFIRMED);
    const res = makeRes();
    await markPregnancyLost({ ...REQ, params: { id: "b1" }, body }, res);
    assert.equal(res.statusCode, 400, JSON.stringify(body));
    assert.match(res.body.message, message);
  }
  assert.deepEqual(LOST_REASONS, ["returned-to-heat", "aborted", "negative-scan", "not-farrowed", "other"]);
  assert.ok(manilaToday() >= "2026-07-20");
});

test("lost — 'scan showed not pregnant' is a reason of its own", async () => {
  const { txCalls } = stubDb(CONFIRMED);
  const res = makeRes();
  await markPregnancyLost({ ...REQ, params: { id: "b1" }, body: { lostDate: "2026-07-20", reason: "negative-scan" } }, res);
  assert.equal(res.statusCode, 200);
  const update = txCalls.find((c) => /UPDATE breedings SET pregnancy_status/.test(c.sql));
  assert.equal(JSON.parse(update.params[0])[0].lostReason, "negative-scan");
});

test("lost — 'didn't farrow by her due date' only from her due date", async () => {
  stubDb(CONFIRMED);
  const early = makeRes();
  await markPregnancyLost({ ...REQ, params: { id: "b1" }, body: { lostDate: "2026-09-01", reason: "not-farrowed" } }, early);
  assert.equal(early.statusCode, 400);
  assert.match(early.body.message, /Her due date is Sep 23, 2026/);

  stubDb(CONFIRMED);
  const onTime = makeRes();
  await markPregnancyLost({ ...REQ, params: { id: "b1" }, body: { lostDate: "2026-09-25", reason: "not-farrowed" } }, onTime);
  assert.equal(onTime.statusCode, 200);
});

test("lost — 'Other' needs a short note of what happened, which is kept", async () => {
  stubDb(CONFIRMED);
  const bare = makeRes();
  await markPregnancyLost({ ...REQ, params: { id: "b1" }, body: { lostDate: "2026-07-20", reason: "other", note: "  " } }, bare);
  assert.equal(bare.statusCode, 400);
  assert.match(bare.body.message, /Please write what happened/);

  const { txCalls } = stubDb(CONFIRMED);
  const res = makeRes();
  await markPregnancyLost(
    { ...REQ, params: { id: "b1" }, body: { lostDate: "2026-07-20", reason: "other", note: " Injured in the pen " } },
    res,
  );
  assert.equal(res.statusCode, 200);
  const update = txCalls.find((c) => /UPDATE breedings SET pregnancy_status/.test(c.sql));
  const last = JSON.parse(update.params[0])[0];
  assert.equal(last.lostReason, "other");
  assert.equal(last.lostNote, "Injured in the pen");
});

test("lost — 404 for another farm's breeding", async () => {
  stubDb({ ...CONFIRMED, farm_id: "farm-2" });
  const res = makeRes();
  await markPregnancyLost({ ...REQ, params: { id: "b1" }, body: { lostDate: "2026-07-20", reason: "aborted" } }, res);
  assert.equal(res.statusCode, 404);
});
