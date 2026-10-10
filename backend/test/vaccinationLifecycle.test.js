// Vaccination, Medication & Practice — lifecycle rules: In Gestation (plan &
// complete sow records), Lactating (≤ 37 days after farrowing, not rebred:
// after-farrowing sow + piglet records), otherwise view-only. Completion
// opens with the record's column window, never in the future, in
// Philippine time. Same pool-stubbing approach as the controller tests.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const rules = require("../src/utils/vaccinationRules");
const { manilaToday } = require("../src/utils/gestation");
const {
  createRecord,
  updateRecord,
  completeRecord,
  undoRecord,
  deleteRecord,
  completeMyRecord,
  lifecycle,
} = require("../src/controllers/vaccinationRecordController");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" }, userProfile: { displayName: "Kurt", role: "Owner" } };
const TODAY = manilaToday();
const plus = (n) => rules.addDays(TODAY, n);

function queuePool(responses) {
  let i = 0;
  const calls = [];
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    return responses[i++] ?? { rows: [] };
  };
  return calls;
}
function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(p) {
      this.body = p;
      return this;
    },
  };
}

const gestation = (efd = plus(20)) => ({
  id: "b1",
  breeding_date: plus(-94),
  expected_farrowing_date: efd,
  farrowing_date: null,
  pregnancy_status: "confirmed",
  completed: false,
});
const farrowed = (daysAgo) => ({
  id: "b1",
  breeding_date: plus(-114 - daysAgo),
  expected_farrowing_date: plus(-daysAgo),
  farrowing_date: plus(-daysAgo),
  pregnancy_status: "confirmed",
  completed: true,
});
const BREEDING = { rows: [{ id: "b1", sow_id: "s1", farm_id: "farm-1", owner_id: "owner-1" }] };
const record = (over = {}) => ({
  id: "v1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  breeding_id: "b1",
  type: "sow",
  name: "PRRS Vaccine",
  category: "vaccine",
  notes: "",
  timing_key: null,
  scheduled_date: TODAY,
  completed: false,
  completed_date: null,
  completed_by: null,
  completion_notes: null,
  is_ad_hoc: false,
  created_at: new Date(),
  updated_at: new Date(),
  ...over,
});
const withBreedings = (list) => {
  lifecycle.loadSowBreedings = async () => list;
};

// ── Pure rules ───────────────────────────────────────────────────────────

test("sowStatusOf — confirmed active = gestation; pending/unsuccessful active = none", () => {
  assert.equal(rules.sowStatusOf([gestation()], TODAY).status, "gestation");
  assert.equal(rules.sowStatusOf([{ ...gestation(), pregnancy_status: "pending" }], TODAY).status, "none");
  assert.equal(rules.sowStatusOf([{ ...gestation(), pregnancy_status: "unsuccessful" }], TODAY).status, "none");
  assert.equal(rules.sowStatusOf([], TODAY).status, "none");
});

test("sowStatusOf — lactating from farrowing day through day 37, then none", () => {
  for (const d of [0, 1, 36, 37]) assert.equal(rules.sowStatusOf([farrowed(d)], TODAY).status, "lactating", `day ${d}`);
  assert.equal(rules.sowStatusOf([farrowed(38)], TODAY).status, "none");
});

test("sowStatusOf — rebred after farrowing ends lactation (even within 37 days)", () => {
  const rebred = { ...gestation(), id: "b2", pregnancy_status: "pending" };
  assert.equal(rules.sowStatusOf([farrowed(5), rebred], TODAY).status, "none");
});

test("writableCycle — only the current cycle; no piglet records during gestation", () => {
  const g = rules.sowStatusOf([gestation()], TODAY);
  assert.ok(rules.writableCycle({ type: "sow", breedingId: "b1" }, g).refDate);
  assert.match(rules.writableCycle({ type: "piglet", breedingId: "b1" }, g).error, /after farrowing/);
  assert.match(rules.writableCycle({ type: "sow", breedingId: "old" }, g).error, /view-only/);
  assert.match(rules.writableCycle({ type: "sow", breedingId: null }, g).error, /view-only/);
  const l = rules.sowStatusOf([farrowed(3)], TODAY);
  assert.equal(rules.writableCycle({ type: "piglet", breedingId: "b1" }, l).refDate, plus(-3));
});

test("slot ranges match the timeline columns", () => {
  assert.deepEqual(rules.slotRangeOf("sow", "2w-bf", "2026-04-15"), { minDate: "2026-04-01", maxDate: "2026-04-04" });
  assert.deepEqual(rules.slotRangeOf("sow", "farrowing", "2026-04-15"), { minDate: "2026-04-15", maxDate: "2026-04-15" });
  assert.deepEqual(rules.slotRangeOf("sow", "1w-af", "2026-04-15"), { minDate: "2026-04-16", maxDate: "2026-04-22" });
  assert.deepEqual(rules.slotRangeOf("piglet", "d3", "2026-04-15"), { minDate: "2026-04-16", maxDate: "2026-04-18" });
  assert.equal(rules.slotRangeOf("sow", "custom", "2026-04-15"), null);
});

test("validateCompletedDate — real, not future, not before the window opens", () => {
  const rec = { type: "sow", timingKey: "2w-bf", scheduledDate: "2026-04-02" };
  assert.match(rules.validateCompletedDate("2026-02-30", rec, "2026-04-15", "2026-10-10"), /real date/);
  assert.match(rules.validateCompletedDate("2026-10-11", rec, "2026-04-15", "2026-10-10"), /future/);
  assert.match(rules.validateCompletedDate("2026-03-31", rec, "2026-04-15", "2026-10-10"), /before 2026-04-01/);
  assert.equal(rules.validateCompletedDate("2026-04-01", rec, "2026-04-15", "2026-10-10"), null); // window start, early OK
});

// ── Controller enforcement ───────────────────────────────────────────────

test("create — Not in Gestation (pending breeding): 409 view-only, no INSERT", async () => {
  withBreedings([{ ...gestation(), pregnancy_status: "pending" }]);
  const calls = queuePool([BREEDING]);
  const res = makeRes();
  await createRecord({ ...REQ, body: { breedingId: "b1", type: "sow", category: "vaccine", name: "X", scheduledDate: TODAY } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(calls.some((c) => /INSERT/.test(c.sql)), false);
});

test("create — piglet record during gestation: 409", async () => {
  withBreedings([gestation()]);
  queuePool([BREEDING]);
  const res = makeRes();
  await createRecord({ ...REQ, body: { breedingId: "b1", type: "piglet", category: "medication", name: "Iron", scheduledDate: TODAY } }, res);
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /after farrowing/);
});

test("create — lactating: piglet and after-farrowing sow records are allowed", async () => {
  withBreedings([farrowed(3)]);
  for (const body of [
    { breedingId: "b1", type: "piglet", category: "medication", name: "Iron", timingKey: "d3", scheduledDate: TODAY },
    { breedingId: "b1", type: "sow", category: "practice", name: "Weaning", timingKey: "4w-af", scheduledDate: plus(25) },
  ]) {
    queuePool([BREEDING, { rows: [record({ type: body.type })] }]);
    const res = makeRes();
    await createRecord({ ...REQ, body: { ...body, category: body.category } }, res);
    assert.equal(res.statusCode, 201, body.name);
  }
});

test("create — scheduled date outside its column window: 400", async () => {
  withBreedings([gestation("2026-12-25")]);
  queuePool([BREEDING]);
  const res = makeRes();
  await createRecord(
    { ...REQ, body: { breedingId: "b1", type: "sow", category: "vaccine", name: "X", timingKey: "2w-bf", scheduledDate: "2026-12-20" } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /between 2026-12-11 and 2026-12-14/);
});

test("create — impossible date: 400 (not a 500)", async () => {
  withBreedings([gestation()]);
  queuePool([BREEDING]);
  const res = makeRes();
  await createRecord({ ...REQ, body: { breedingId: "b1", type: "sow", category: "vaccine", name: "X", scheduledDate: "2026-02-30" } }, res);
  assert.equal(res.statusCode, 400);
});

test("validateScheduledDate — a planned date can't be in the past (unchanged dates are left alone)", () => {
  const rec = (d) => ({ type: "sow", timingKey: null, scheduledDate: d });
  assert.match(rules.validateScheduledDate(rec("2026-10-09"), null, "2026-10-10"), /can't be in the past/);
  assert.equal(rules.validateScheduledDate(rec("2026-10-10"), null, "2026-10-10"), null);
  assert.equal(rules.validateScheduledDate(rec("2026-10-09"), null, "2026-10-10", "2026-10-09"), null);
});

test("create — a planned record dated in the past: 400, no INSERT (even inside its window)", async () => {
  withBreedings([farrowed(10)]); // "2w-af" window = day 8..14, so day 8 and 9 are past
  const calls = queuePool([BREEDING]);
  const res = makeRes();
  await createRecord(
    { ...REQ, body: { breedingId: "b1", type: "sow", category: "vaccine", name: "X", timingKey: "2w-af", scheduledDate: plus(-2) } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /can't be in the past/);
  assert.equal(calls.some((c) => /INSERT/.test(c.sql)), false);
});

test("create — a missed window can still be recorded as done", async () => {
  withBreedings([farrowed(10)]);
  queuePool([BREEDING, { rows: [record({ completed: true })] }]);
  const res = makeRes();
  await createRecord(
    {
      ...REQ,
      body: { breedingId: "b1", type: "sow", category: "vaccine", name: "X", timingKey: "1w-af", isAdHoc: true, completedDate: plus(-4) },
    },
    res
  );
  assert.equal(res.statusCode, 201);
});

test("edit — moving a plan into the past: 400; keeping an overdue date while renaming: OK", async () => {
  withBreedings([gestation()]);
  let calls = queuePool([{ rows: [record({ scheduled_date: TODAY })] }]);
  let res = makeRes();
  await updateRecord({ ...REQ, params: { id: "v1" }, body: { scheduledDate: plus(-1) } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.some((c) => /UPDATE/.test(c.sql)), false);

  calls = queuePool([{ rows: [record({ scheduled_date: plus(-3) })] }, { rows: [record({ scheduled_date: plus(-3) })] }]);
  res = makeRes();
  await updateRecord({ ...REQ, params: { id: "v1" }, body: { name: "Renamed", scheduledDate: plus(-3) } }, res);
  assert.equal(res.statusCode, 200);
});

test("Mark Done — before the record's window opens: 400, no UPDATE", async () => {
  withBreedings([gestation(plus(20))]);
  const calls = queuePool([{ rows: [record({ timing_key: "2w-bf", scheduled_date: plus(6) })] }]);
  const res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /can't be completed before/);
  assert.equal(calls.some((c) => /UPDATE/.test(c.sql)), false);
});

test("Mark Done — defaults to today in Philippine time", async () => {
  withBreedings([gestation()]);
  const calls = queuePool([{ rows: [record({ scheduled_date: TODAY })] }, { rows: [record({ completed: true })] }]);
  const res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.find((c) => /UPDATE/.test(c.sql)).params[0], TODAY);
});

test("Mark Done — a future completion date: 400", async () => {
  withBreedings([gestation()]);
  queuePool([{ rows: [record({ scheduled_date: TODAY })] }]);
  const res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: { completedDate: plus(1) } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /future/);
});

test("view-only after weaning: Mark Done, Undo, Edit and Delete are all 409 (Owner and Caretaker)", async () => {
  withBreedings([farrowed(60)]);
  for (const [name, call] of [
    ["complete", (res) => completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res)],
    ["undo", (res) => undoRecord({ ...REQ, params: { id: "v1" } }, res)],
    ["update", (res) => updateRecord({ ...REQ, params: { id: "v1" }, body: { notes: "x" } }, res)],
    ["delete", (res) => deleteRecord({ ...REQ, params: { id: "v1" } }, res)],
  ]) {
    const calls = queuePool([{ rows: [record({ completed: name === "undo" })] }]);
    const res = makeRes();
    await call(res);
    assert.equal(res.statusCode, 409, name);
    assert.equal(calls.some((c) => /UPDATE|DELETE/.test(c.sql)), false, name);
  }

  // Caretaker endpoint, same rule.
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [record()] },
    { rows: [{ assigned_to: "c1" }] },
  ]);
  const res = makeRes();
  await completeMyRecord({ user: { uid: "cg-1" }, userProfile: { displayName: "Ana" }, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(calls.some((c) => /UPDATE/.test(c.sql)), false);
});

test("a previous (completed) cycle stays view-only while the sow is in a new gestation", async () => {
  withBreedings([{ ...farrowed(200), id: "old" }, { ...gestation(), id: "b2" }]);
  const calls = queuePool([{ rows: [record({ breeding_id: "old" })] }]);
  const res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(calls.some((c) => /UPDATE/.test(c.sql)), false);
});

// ── After-farrowing records planned during gestation ─────────────────────

test("awaitingFarrowingError — in gestation, After Farrowing records have no date and can't be done", () => {
  const rec = { type: "sow", timingKey: "1w-af", scheduledDate: null };
  assert.equal(rules.awaitingFarrowingError(rec, "gestation"), null);
  assert.match(rules.awaitingFarrowingError({ ...rec, scheduledDate: "2026-11-02" }, "gestation"), /actual farrowing day/);
  assert.match(rules.awaitingFarrowingError({ ...rec, completing: true }, "gestation"), /actual farrowing day/);
  // Before-farrowing records, piglets, and lactating sows are unaffected.
  assert.equal(rules.awaitingFarrowingError({ ...rec, timingKey: "2w-bf", scheduledDate: "2026-10-12" }, "gestation"), null);
  assert.equal(rules.awaitingFarrowingError({ ...rec, scheduledDate: "2026-11-02" }, "lactating"), null);
});

test("syncVaccinationDatesToFarrowing — dates open after-farrowing + piglet records from the actual day; clears on delete", async () => {
  const calls = [];
  const exec = { query: async (sql, params) => calls.push({ sql, params }) };
  await rules.syncVaccinationDatesToFarrowing(exec, "b1", "2026-10-22");
  assert.equal(calls.length, 2);
  assert.match(calls[0].sql, /type = 'sow' AND NOT completed/);
  assert.match(calls[0].sql, /WHEN '1w-af' THEN 7/);
  assert.deepEqual(calls[0].params.slice(0, 2), ["b1", "2026-10-22"]);
  assert.ok(calls[0].params[2].includes("35d-af") && !calls[0].params[2].includes("farrowing"));
  assert.match(calls[1].sql, /type = 'piglet' AND NOT completed/);

  calls.length = 0;
  await rules.syncVaccinationDatesToFarrowing(exec, "b1", null);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /SET scheduled_date = NULL/);
});

test("create — in gestation, an After Farrowing record is saved WITHOUT a date", async () => {
  withBreedings([gestation()]);
  const calls = queuePool([BREEDING, { rows: [record({ timing_key: "1w-af", scheduled_date: null })] }]);
  const res = makeRes();
  await createRecord(
    { ...REQ, body: { breedingId: "b1", type: "sow", category: "vaccine", name: "Iron", timingKey: "1w-af" } },
    res
  );
  assert.equal(res.statusCode, 201);
  const insert = calls.find((c) => /INSERT INTO vaccination_records/.test(c.sql));
  assert.ok(insert);
  assert.ok(insert.params.includes(null));
});

test("create — in gestation, an After Farrowing record with a date, or recorded as done: 400", async () => {
  withBreedings([gestation()]);
  for (const extra of [{ scheduledDate: plus(40) }, { isAdHoc: true, completedDate: TODAY }]) {
    const calls = queuePool([BREEDING]);
    const res = makeRes();
    await createRecord(
      { ...REQ, body: { breedingId: "b1", type: "sow", category: "vaccine", name: "Iron", timingKey: "1w-af", ...extra } },
      res
    );
    assert.equal(res.statusCode, 400, JSON.stringify(extra));
    assert.match(res.body.message, /actual farrowing day/);
    assert.equal(calls.some((c) => /INSERT/.test(c.sql)), false);
  }
});

test("Mark Done / date edit on an After Farrowing record during gestation: 400", async () => {
  withBreedings([gestation()]);
  const waiting = record({ timing_key: "1w-af", scheduled_date: null });

  let calls = queuePool([{ rows: [waiting] }]);
  let res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.some((c) => /UPDATE/.test(c.sql)), false);

  calls = queuePool([{ rows: [waiting] }]);
  res = makeRes();
  await updateRecord({ ...REQ, params: { id: "v1" }, body: { scheduledDate: plus(40) } }, res);
  assert.equal(res.statusCode, 400);

  // Renaming it (date stays empty) is fine.
  queuePool([{ rows: [waiting] }, { rows: [{ ...waiting, name: "Iron Shot" }] }]);
  res = makeRes();
  await updateRecord({ ...REQ, params: { id: "v1" }, body: { name: "Iron Shot", scheduledDate: null } }, res);
  assert.equal(res.statusCode, 200);
});
