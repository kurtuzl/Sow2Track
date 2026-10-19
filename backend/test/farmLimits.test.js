// Real-farm limits: sows farrow 105–125 days after breeding (same range as
// "previous gestation days"), a litter has 1–30 piglets, only a confirmed
// pregnancy farrows, a pregnancy can't be confirmed before Day 18, and a new
// breeding can't be dated on or before her last farrowing. Pool stubbed.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { farrowBreeding, createBreeding, confirmPregnancy } = require("../src/controllers/breedingController");
const { farrowingDayError, litterSizeError, confirmTooEarlyError, manilaToday } = require("../src/utils/gestation");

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
const addDays = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);

// ── Pure rules ───────────────────────────────────────────────────────────

test("farrowingDayError — Day 105–125 is fine; earlier says Pregnancy lost, later says check the breeding date", () => {
  const bred = "2026-01-01";
  assert.equal(farrowingDayError(bred, addDays(bred, 105)), null);
  assert.equal(farrowingDayError(bred, addDays(bred, 125)), null);
  assert.match(farrowingDayError(bred, addDays(bred, 104)), /Day 104 is too early for a farrowing.*Day 105 and 125.*Pregnancy lost/);
  assert.match(farrowingDayError(bred, bred), /Day 0/);
  assert.match(farrowingDayError(bred, addDays(bred, 126)), /Day 126 is too late for a farrowing.*breeding date/);
});

test("litterSizeError — 1–30 piglets; 0 means use Pregnancy lost; over 30 is a typo", () => {
  assert.equal(litterSizeError(1), null);
  assert.equal(litterSizeError(30), null);
  assert.match(litterSizeError(0), /Pregnancy lost/);
  assert.match(litterSizeError(31), /30 at most/);
});

test("confirmTooEarlyError — from Day 18 (the first heat check)", () => {
  assert.equal(confirmTooEarlyError("2026-10-01", "2026-10-19"), null);
  assert.equal(
    confirmTooEarlyError("2026-10-01", "2026-10-18"),
    "Too early to confirm (Day 17). You can confirm from Day 18 (Oct 19, 2026)."
  );
});

// ── Endpoints ────────────────────────────────────────────────────────────

const BRED = "2026-01-01";
const ROW = {
  id: "b1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  sow_number: "BELLA",
  breeding_date: BRED,
  expected_farrowing_date: addDays(BRED, 114),
  pregnancy_status: "confirmed",
  breeding_attempts: [{ date: BRED, boarId: "bo1", result: "confirmed" }],
  completed: false,
};
const LITTER = { totalBorn: 10, bornAlive: 9, stillborn: 1, mummified: 0 };

function stub(breeding, { lastFarrowing = null } = {}) {
  const tx = [];
  pool.query = async (sql) => {
    if (/FROM breedings WHERE id/.test(sql)) return { rows: breeding ? [breeding] : [] };
    if (/max\(farrowing_date\)/.test(sql)) return { rows: [{ last: lastFarrowing }] };
    if (/FROM sows WHERE id/.test(sql)) return { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] };
    return { rows: [] };
  };
  pool.connect = async () => ({
    query: async (sql) => {
      tx.push(sql);
      return { rows: [] };
    },
    release: () => {},
  });
  return tx;
}

const farrow = async (breeding, body) => {
  const tx = stub(breeding);
  const res = makeRes();
  await farrowBreeding({ ...REQ, params: { id: "b1" }, body }, res);
  return { res, tx };
};

test("Farrowed — Day 45 is refused (nothing saved)", async () => {
  const { res, tx } = await farrow(ROW, { farrowingDate: addDays(BRED, 45), ...LITTER });
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Day 45 is too early for a farrowing/);
  assert.equal(tx.length, 0);
});

test("Farrowed — Day 140 is refused", async () => {
  const { res } = await farrow(ROW, { farrowingDate: addDays(BRED, 140), ...LITTER });
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Day 140 is too late for a farrowing/);
});

test("Farrowed — only a confirmed pregnancy", async () => {
  for (const status of ["pending", "unsuccessful"]) {
    const { res } = await farrow({ ...ROW, pregnancy_status: status }, { farrowingDate: addDays(BRED, 114), ...LITTER });
    assert.equal(res.statusCode, 409, status);
  }
});

test("Farrowed — 0 piglets or over 30 is refused", async () => {
  const zero = await farrow(ROW, { farrowingDate: addDays(BRED, 114), totalBorn: 0, bornAlive: 0, stillborn: 0, mummified: 0 });
  assert.equal(zero.res.statusCode, 400);
  assert.match(zero.res.body.message, /Pregnancy lost/);
  const huge = await farrow(ROW, { farrowingDate: addDays(BRED, 114), totalBorn: 40, bornAlive: 40, stillborn: 0, mummified: 0 });
  assert.equal(huge.res.statusCode, 400);
  assert.match(huge.res.body.message, /30 at most/);
});

test("New Breeding — dated on or before her last farrowing is refused", async () => {
  stub(null, { lastFarrowing: "2026-05-01" });
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "BELLA", breedingDate: "2026-05-01", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, "The breeding date must be after her last farrowing (May 1, 2026).");
});

test("Confirm — refused before Day 18", async () => {
  const bred = addDays(manilaToday(), -5);
  stub({ ...ROW, breeding_date: bred, pregnancy_status: "pending" });
  const res = makeRes();
  await confirmPregnancy({ ...REQ, params: { id: "b1" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Too early to confirm \(Day 5\)\. You can confirm from Day 18/);
});

test("readableDate — messages show dates the way people read them", () => {
  const { readableDate } = require("../src/utils/gestation");
  assert.equal(readableDate("2026-09-21"), "Sep 21, 2026");
  assert.equal(readableDate("2027-01-05"), "Jan 5, 2027");
  assert.equal(readableDate("not a date"), "not a date");
});
