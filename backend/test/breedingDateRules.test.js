// Breeding / rebreeding / farrowing date rules — Philippine-time "today",
// real calendar dates only, no future events, sane ranges, and attempt
// history kept in step with an edited breeding date. Same pool-stubbing
// approach as breedingController.test.js (no real database connection).

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  createBreeding,
  updateBreeding,
  confirmPregnancy,
  rebreed,
  farrowBreeding,
} = require("../src/controllers/breedingController");
const {
  manilaToday,
  isRealDate,
  validateEventDate,
  withCurrentAttemptDate,
  previousAttemptDate,
} = require("../src/utils/gestation");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };
const FUTURE = "2099-01-01";

function queuePool(responses) {
  let i = 0;
  const calls = [];
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    const next = responses[i++];
    if (next instanceof Error) throw next;
    return next ?? { rows: [] };
  };
  return calls;
}

function queueTransaction(clientResponses) {
  let i = 0;
  const calls = [];
  pool.connect = async () => ({
    query: async (sql, params) => {
      calls.push({ sql, params });
      return clientResponses[i++] ?? {};
    },
    release: () => {},
  });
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

const ROW = {
  id: "b1",
  sow_id: "s1",
  sow_number: "SOW-01",
  breed: "Yorkshire",
  breeding_date: "2026-01-20",
  gestation_days: 114,
  expected_farrowing_date: "2026-05-14",
  boar_id: "bo1",
  notes: "",
  pregnancy_status: "confirmed",
  breeding_attempts: [
    { date: "2026-01-01", boarId: "bo0", result: "unsuccessful" },
    { date: "2026-01-20", boarId: "bo1", result: "confirmed" },
  ],
  completed: false,
  farrowing_date: null,
  total_born: null,
  born_alive: null,
  stillborn: null,
  mummified: null,
  farrowing_notes: "",
  farm_id: "farm-1",
  owner_id: "owner-1",
  created_at: new Date("2026-01-01T00:00:00.000Z"),
};

const LITTER = { totalBorn: 10, bornAlive: 9, stillborn: 1, mummified: 0 };

// ── Pure helpers ─────────────────────────────────────────────────────────

test("manilaToday — the date flips at midnight Philippine time (UTC+8), not server time", () => {
  assert.equal(manilaToday(new Date("2026-10-09T15:59:59Z")), "2026-10-09"); // 11:59 PM PHT
  assert.equal(manilaToday(new Date("2026-10-09T16:00:00Z")), "2026-10-10"); // 12:00 AM PHT
  assert.equal(manilaToday(new Date("2026-12-31T16:30:00Z")), "2027-01-01");
});

test("isRealDate — rejects impossible calendar dates and bad formats", () => {
  for (const ok of ["2026-10-09", "2028-02-29", "2026-12-31"]) assert.equal(isRealDate(ok), true, ok);
  for (const bad of ["2026-02-30", "2026-02-29", "2026-13-01", "2026-04-31", "2026-10-9", "", null, 20261009]) {
    assert.equal(isRealDate(bad), false, String(bad));
  }
});

test("validateEventDate — real date, not in the future (PH time), optional lower bound", () => {
  const now = new Date("2026-10-09T16:30:00Z"); // Oct 10, 12:30 AM in Manila
  assert.equal(validateEventDate("2026-10-10", "breedingDate", { now }), null); // already today in PH
  assert.match(validateEventDate("2026-10-11", "breedingDate", { now }), /future/);
  assert.match(validateEventDate("2026-02-30", "breedingDate", { now }), /real date/);
  assert.match(
    validateEventDate("2026-10-01", "breedingDate", { now, notBefore: "2026-10-05", notBeforeLabel: "X" }),
    /cannot be before X \(Oct 5, 2026\)/
  );
  assert.equal(validateEventDate("2026-10-05", "breedingDate", { now, notBefore: "2026-10-05" }), null);
});

test("withCurrentAttemptDate — only the newest attempt changes; earlier attempts and other fields are untouched", () => {
  const before = ROW.breeding_attempts;
  const after = withCurrentAttemptDate(before, "2026-01-25");
  assert.deepEqual(after, [
    { date: "2026-01-01", boarId: "bo0", result: "unsuccessful" },
    { date: "2026-01-25", boarId: "bo1", result: "confirmed" },
  ]);
  assert.equal(before[1].date, "2026-01-20"); // non-mutating
  assert.deepEqual(withCurrentAttemptDate([], "2026-01-25"), []);
  assert.equal(previousAttemptDate(before), "2026-01-01");
  assert.equal(previousAttemptDate([before[1]]), null);
});

// ── createBreeding ───────────────────────────────────────────────────────

test("createBreeding — 400 for a future breeding date, before any DB access", async () => {
  const calls = queuePool([]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: FUTURE, boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /future/);
  assert.equal(calls.length, 0);
});

test("createBreeding — 400 (not 500) for an impossible date like Feb 30", async () => {
  queuePool([]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-02-30", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /real date/);
});

// ── updateBreeding ───────────────────────────────────────────────────────

test("updateBreeding — 400 for a future breeding date", async () => {
  queuePool([]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: FUTURE } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /future/);
});

test("updateBreeding — 400 when the new breeding date is before the previous (failed) attempt", async () => {
  queuePool([{ rows: [ROW] }]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2025-12-31" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /previous breeding attempt \(Jan 1, 2026\)/);
});

test("updateBreeding — editing the breeding date updates only the current attempt in the history", async () => {
  queuePool([{ rows: [ROW] }, { rows: [{ assigned_to: null }] }]);
  const tx = queueTransaction([{}, { rows: [{ ...ROW, breeding_date: "2026-01-25" }] }, {}]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-01-25" } }, res);
  assert.equal(res.statusCode, 200);
  const update = tx.find((c) => /UPDATE breedings SET/.test(c.sql));
  assert.match(update.sql, /breeding_attempts = \$/);
  const attempts = JSON.parse(update.params.find((p) => typeof p === "string" && p.startsWith("[")));
  assert.deepEqual(attempts, [
    { date: "2026-01-01", boarId: "bo0", result: "unsuccessful" },
    { date: "2026-01-25", boarId: "bo1", result: "confirmed" },
  ]);
  assert.ok(update.params.includes("2026-05-19")); // EFD recomputed from the new date
});

test("updateBreeding — leaves the attempt history alone when the breeding date doesn't change", async () => {
  queuePool([{ rows: [ROW] }, { rows: [{ assigned_to: null }] }]);
  const tx = queueTransaction([{}, { rows: [ROW] }, {}]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: ROW.breeding_date, notes: "x" } }, res);
  assert.equal(res.statusCode, 200);
  const update = tx.find((c) => /UPDATE breedings SET/.test(c.sql));
  assert.doesNotMatch(update.sql.split("RETURNING")[0], /breeding_attempts/);
});

test("updateBreeding — 400 for a farrowing-record edit dated before the breeding date or in the future", async () => {
  const completed = { ...ROW, completed: true, farrowing_date: "2026-05-14" };
  queuePool([{ rows: [completed] }]);
  let res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { farrowingDate: "2026-01-10", ...LITTER } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /before the breeding date/);

  queuePool([]);
  res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { farrowingDate: FUTURE, ...LITTER } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /future/);
});

test("updateBreeding — 400 when moving the breeding date after an existing farrowing date", async () => {
  const completed = {
    ...ROW,
    breeding_attempts: [ROW.breeding_attempts[1]],
    completed: true,
    farrowing_date: "2026-05-14",
  };
  queuePool([{ rows: [completed] }]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-06-01" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /can't be before the breeding date/);
});

// ── confirmPregnancy ─────────────────────────────────────────────────────

test("confirmPregnancy — 400 and no update while the breeding date is still in the future", async () => {
  const calls = queuePool([{ rows: [{ ...ROW, pregnancy_status: "pending", breeding_date: FUTURE }] }]);
  const tx = queueTransaction([]);
  const res = makeRes();
  await confirmPregnancy({ params: { id: "b1" }, ...REQ }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /before its breeding date/);
  assert.equal(calls.length, 1);
  assert.equal(tx.length, 0);
});

// ── rebreed ──────────────────────────────────────────────────────────────

const FAILED = {
  ...ROW,
  pregnancy_status: "unsuccessful",
  breeding_attempts: [{ date: "2026-01-01", boarId: "bo0", result: "unsuccessful" }],
  breeding_date: "2026-01-01",
};

test("rebreed — 409 unless the breeding is unsuccessful", async () => {
  for (const status of ["pending", "confirmed"]) {
    queuePool([{ rows: [{ ...FAILED, pregnancy_status: status }] }]);
    const res = makeRes();
    await rebreed({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-02-01" } }, res);
    assert.equal(res.statusCode, 409, status);
    assert.match(res.body.message, /Only an unsuccessful breeding/);
  }
});

test("rebreed — 409 when the breeding already has a farrowing record", async () => {
  queuePool([{ rows: [{ ...FAILED, completed: true, farrowing_date: "2026-05-01" }] }]);
  const res = makeRes();
  await rebreed({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-02-01" } }, res);
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /farrowing record/);
});

test("rebreed — 400 for a future, impossible, or before-the-failed-attempt date", async () => {
  for (const [date, pattern] of [
    [FUTURE, /future/],
    ["2026-02-30", /real date/],
    ["2025-12-31", /before the unsuccessful breeding attempt \(Jan 1, 2026\)/],
  ]) {
    const calls = queuePool([{ rows: [FAILED] }]);
    const res = makeRes();
    await rebreed({ params: { id: "b1" }, ...REQ, body: { breedingDate: date } }, res);
    assert.equal(res.statusCode, 400, date);
    assert.match(res.body.message, pattern);
    assert.equal(calls.length, 1, "no UPDATE");
  }
});

test("rebreed — a valid date appends a new pending attempt and keeps the failed one", async () => {
  const calls = queuePool([
    { rows: [FAILED] },
    { rows: [{ ...FAILED, breeding_date: "2026-01-01", pregnancy_status: "pending" }] },
    { rows: [{ assigned_to: null }] },
  ]);
  const res = makeRes();
  await rebreed({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-01-01" } }, res); // same day is allowed
  assert.equal(res.statusCode, 200);
  const update = calls.find((c) => /UPDATE breedings SET/.test(c.sql));
  assert.deepEqual(JSON.parse(update.params[3]), [
    { date: "2026-01-01", boarId: "bo0", result: "unsuccessful" },
    { date: "2026-01-01", boarId: "bo1", result: "pending" },
  ]);
});

// ── farrowBreeding ───────────────────────────────────────────────────────

test("farrowBreeding — 400 for a future farrowing date", async () => {
  queuePool([{ rows: [ROW] }]);
  const res = makeRes();
  await farrowBreeding({ params: { id: "b1" }, ...REQ, body: { farrowingDate: FUTURE, ...LITTER } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /future/);
});

test("farrowBreeding — 400 for a farrowing date before the breeding date", async () => {
  const tx = queueTransaction([]);
  queuePool([{ rows: [ROW] }]);
  const res = makeRes();
  await farrowBreeding({ params: { id: "b1" }, ...REQ, body: { farrowingDate: "2026-01-19", ...LITTER } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /before the breeding date \(Jan 20, 2026\)/);
  assert.equal(tx.length, 0);
});

// ── Recorded breeding vs confirmed pregnancy ─────────────────────────────

test("createBreeding — a recorded breeding is always pending, never auto-confirmed", async () => {
  const calls = queuePool([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }, // checkSow
    { rows: [{ last: null }] }, // no earlier farrowing
    { rows: [] }, // no litter still nursing
    { rows: [] }, // no active breeding
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", archived: false }] }, // checkBoar
    { rows: [{ ...ROW, pregnancy_status: "pending" }] }, // INSERT ... RETURNING
    { rows: [{ assigned_to: null }] }, // sow lookup — no notify
  ]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-20", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 201);
  const insert = calls.find((c) => /INSERT INTO breedings/.test(c.sql));
  assert.ok(insert, "expected the INSERT");
  assert.match(insert.sql, /'pending'/);
  assert.doesNotMatch(insert.sql, /'confirmed'/);
  assert.deepEqual(JSON.parse(insert.params.find((p) => typeof p === "string" && p.startsWith("["))), [
    { date: "2026-01-20", boarId: "bo1", result: "pending" },
  ]);
});

test("updateBreeding — correcting the date of a pregnancy confirmed while future-dated resets it to pending", async () => {
  const premature = {
    ...ROW,
    breeding_date: FUTURE,
    pregnancy_status: "confirmed",
    breeding_attempts: [
      { date: "2026-01-01", boarId: "bo0", result: "unsuccessful" },
      { date: FUTURE, boarId: "bo1", result: "confirmed" },
    ],
  };
  queuePool([{ rows: [premature] }, { rows: [{ assigned_to: null }] }]);
  const tx = queueTransaction([{}, { rows: [{ ...premature, breeding_date: "2026-01-05" }] }, {}]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-01-05" } }, res);
  assert.equal(res.statusCode, 200);
  const update = tx.find((c) => /UPDATE breedings SET/.test(c.sql));
  assert.match(update.sql.split("RETURNING")[0], /pregnancy_status = 'pending'/);
  const attempts = JSON.parse(update.params.find((p) => typeof p === "string" && p.startsWith("[")));
  assert.deepEqual(attempts, [
    { date: "2026-01-01", boarId: "bo0", result: "unsuccessful" }, // earlier failed attempt untouched
    { date: "2026-01-05", boarId: "bo1", result: "pending" },
  ]);
  assert.ok(update.params.includes("2026-04-29")); // EFD from the actual date (Jan 5 + 114)
});

test("updateBreeding — correcting the date of a normally confirmed pregnancy keeps it confirmed", async () => {
  queuePool([{ rows: [ROW] }, { rows: [{ assigned_to: null }] }]);
  const tx = queueTransaction([{}, { rows: [ROW] }, {}]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-01-22" } }, res);
  assert.equal(res.statusCode, 200);
  const update = tx.find((c) => /UPDATE breedings SET/.test(c.sql));
  assert.doesNotMatch(update.sql.split("RETURNING")[0], /pregnancy_status/);
  const attempts = JSON.parse(update.params.find((p) => typeof p === "string" && p.startsWith("[")));
  assert.equal(attempts[1].result, "confirmed");
});

// ── What moves with a corrected breeding / farrowing date ─────────────────

function routePool(route) {
  pool.query = async (sql, params) => route(sql, params) ?? { rows: [] };
}
function routeTransaction(route) {
  const calls = [];
  pool.connect = async () => ({
    query: async (sql, params) => {
      calls.push({ sql, params });
      return route(sql, params) ?? { rows: [], rowCount: 0 };
    },
    release: () => {},
  });
  return calls;
}

test("updateBreeding — a corrected breeding date moves her open Heat Check tasks and health-check days with it; says what moved", async () => {
  routePool((sql) => (/FROM breedings WHERE id/.test(sql) ? { rows: [ROW] } : null));
  const tx = routeTransaction((sql) => {
    if (/UPDATE breedings SET/.test(sql)) return { rows: [{ ...ROW, breeding_date: "2026-01-25", expected_farrowing_date: "2026-05-19" }] };
    if (/UPDATE tasks SET due_date = due_date/.test(sql)) return { rows: [], rowCount: 2 };
    if (/UPDATE vaccination_records SET scheduled_date = scheduled_date/.test(sql)) return { rows: [], rowCount: 3 };
    return null;
  });
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-01-25" } }, res);
  assert.equal(res.statusCode, 200);
  const heat = tx.find((c) => /UPDATE tasks SET due_date = due_date/.test(c.sql));
  assert.deepEqual(heat.params, ["s1", 5]);
  const days = tx.find((c) => /UPDATE health_assessments SET gestation_day/.test(c.sql));
  assert.deepEqual(days.params, ["b1", 5]);
  assert.deepEqual(res.body.moved, { plans: 3, heatTasks: 2, days: 5 });
});

test("updateBreeding — 400: a corrected farrowing date can't reach into her next cycle", async () => {
  const completed = { ...ROW, completed: true, farrowing_date: "2026-05-14" };
  routePool((sql) => {
    if (/FROM breedings WHERE id/.test(sql)) return { rows: [completed] };
    if (/MIN\(breeding_date\)/.test(sql)) return { rows: [{ next: "2026-05-18" }] };
    return null;
  });
  const tx = routeTransaction(() => null);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { farrowingDate: "2026-05-20", ...LITTER } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /before her next breeding/);
  assert.equal(tx.length, 0);
});
