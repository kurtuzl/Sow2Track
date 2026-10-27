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

test("writableCycle — only the current cycle; piglet plans allowed in gestation (they wait for farrowing)", () => {
  const g = rules.sowStatusOf([gestation()], TODAY);
  assert.ok(rules.writableCycle({ type: "sow", breedingId: "b1" }, g).refDate);
  assert.equal(rules.writableCycle({ type: "piglet", breedingId: "b1" }, g).status, "gestation");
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

test("validateCompletedDate — real, not future, never before its planned day", () => {
  const rec = { type: "sow", timingKey: "2w-bf", scheduledDate: "2026-04-02" };
  assert.match(rules.validateCompletedDate("2026-02-30", rec, "2026-04-15", "2026-10-10"), /real date/);
  assert.match(rules.validateCompletedDate("2026-10-11", rec, "2026-04-15", "2026-10-10"), /future/);
  // The window opens Apr 1, but it was planned for Apr 2: never early.
  assert.match(rules.validateCompletedDate("2026-04-01", rec, "2026-04-15", "2026-10-10"), /before Apr 2, 2026/);
  assert.equal(rules.validateCompletedDate("2026-04-02", rec, "2026-04-15", "2026-10-10"), null); // its planned day
  // Not planned yet: from its window start.
  assert.equal(rules.validateCompletedDate("2026-04-01", { ...rec, scheduledDate: null }, "2026-04-15", "2026-10-10"), null);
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

test("create — piglet plan during gestation: saved WITHOUT a date; a date or 'done' is refused", async () => {
  withBreedings([gestation()]);
  queuePool([BREEDING, { rows: [record({ type: "piglet", timing_key: "d3", scheduled_date: null })] }]);
  let res = makeRes();
  await createRecord({ ...REQ, body: { breedingId: "b1", type: "piglet", category: "medication", name: "Iron", timingKey: "d3" } }, res);
  assert.equal(res.statusCode, 201);

  for (const extra of [{ scheduledDate: plus(30) }, { isAdHoc: true, completedDate: TODAY }]) {
    const calls = queuePool([BREEDING]);
    res = makeRes();
    await createRecord(
      { ...REQ, body: { breedingId: "b1", type: "piglet", category: "medication", name: "Iron", timingKey: "d3", ...extra } },
      res
    );
    assert.equal(res.statusCode, 400, JSON.stringify(extra));
    assert.match(res.body.message, /actual farrowing day/);
    assert.equal(calls.some((c) => /INSERT/.test(c.sql)), false);
  }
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
  assert.match(res.body.message, /between Dec 11, 2026 and Dec 14, 2026/);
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
  assert.match(res.body.message, /can't be marked done before/);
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

  // Caretaker endpoint, same rule (a plan given to them).
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [record({ linked_task: { id: "t1", assigned_to: "c1", completed: false } })] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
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

test("syncVaccinationDatesToFarrowing — dates open farrowing-day, after-farrowing + piglet records from the actual day; clears on delete", async () => {
  const calls = [];
  const exec = { query: async (sql, params) => calls.push({ sql, params }) };
  await rules.syncVaccinationDatesToFarrowing(exec, "b1", "2026-10-22");
  assert.equal(calls.length, 3);
  // Tasks made for these plans follow their new dates.
  assert.match(calls[2].sql, /UPDATE tasks t SET due_date = vr.scheduled_date/);
  assert.match(calls[2].sql, /vr\.breeding_id = \$1/);
  assert.deepEqual(calls[2].params, ["b1"]);
  assert.match(calls[0].sql, /type = 'sow' AND NOT completed/);
  assert.match(calls[0].sql, /WHEN '1w-af' THEN 7/);
  assert.deepEqual(calls[0].params.slice(0, 2), ["b1", "2026-10-22"]);
  // Farrowing Day (offset 0) and every After Farrowing column — never Before Farrowing.
  assert.ok(calls[0].params[2].includes("farrowing") && calls[0].params[2].includes("35d-af"));
  assert.ok(!calls[0].params[2].some((k) => k.endsWith("-bf")));
  assert.match(calls[0].sql, /WHEN 'farrowing' THEN 0/);
  assert.match(calls[1].sql, /type = 'piglet' AND NOT completed/);

  calls.length = 0;
  await rules.syncVaccinationDatesToFarrowing(exec, "b1", null);
  assert.equal(calls.length, 2);
  assert.match(calls[0].sql, /SET scheduled_date = NULL/);
  assert.match(calls[1].sql, /type = 'piglet' AND NOT completed/);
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

test("awaitingFarrowingError — Farrowing Day waits for the actual day too", () => {
  const rec = { type: "sow", timingKey: "farrowing", scheduledDate: null };
  assert.equal(rules.awaitingFarrowingError(rec, "gestation"), null);
  assert.match(rules.awaitingFarrowingError({ ...rec, scheduledDate: "2027-01-01" }, "gestation"), /actual farrowing day/);
  assert.match(rules.awaitingFarrowingError({ ...rec, completing: true }, "gestation"), /actual farrowing day/);
  assert.equal(rules.awaitingFarrowingError({ ...rec, completing: true }, "lactating"), null);
});

test("completeFarrowingDayPlan — marks only this cycle's open Farrowing Day records done on the farrowing date", async () => {
  const calls = [];
  const exec = { query: async (sql, params) => calls.push({ sql, params }) };
  await rules.completeFarrowingDayPlan(exec, "b1", ["v1", "", 7, "v2"], "2026-12-29", "Kurt • Owner");
  assert.equal(calls.length, 2);
  assert.match(calls[0].sql, /timing_key = 'farrowing' AND NOT completed/);
  assert.deepEqual(calls[0].params, [["v1", "v2"], "b1", "2026-12-29", "Kurt • Owner", null]);
  // A task made for a plan given at farrowing is done too.
  assert.match(calls[1].sql, /UPDATE tasks SET completed = true/);
  assert.deepEqual(calls[1].params, [["v1", "v2"], "b1"]);

  calls.length = 0;
  await rules.completeFarrowingDayPlan(exec, "b1", undefined, "2026-12-29", "Kurt • Owner");
  await rules.completeFarrowingDayPlan(exec, "b1", [], "2026-12-29", "Kurt • Owner");
  assert.equal(calls.length, 0);
});

test("recordFarrowingDayGiven — only suggested names; a done Farrowing Day record on the farrowing date, never twice", async () => {
  const calls = [];
  const exec = { query: async (sql, params) => calls.push({ sql, params }) };
  await rules.recordFarrowingDayGiven(exec, "b1", [" antibiotic injection ", "Made Up", 7], "2026-12-29", "Kurt • Owner", "u1");
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /INSERT INTO vaccination_records/);
  assert.match(calls[0].sql, /'farrowing', \$4, true, \$4/);
  assert.match(calls[0].sql, /NOT EXISTS/);
  assert.deepEqual(calls[0].params, ["b1", "Antibiotic Injection", "medication", "2026-12-29", "Kurt • Owner", "u1"]);

  calls.length = 0;
  await rules.recordFarrowingDayGiven(exec, "b1", undefined, "2026-12-29", "Kurt • Owner");
  await rules.recordFarrowingDayGiven(exec, "b1", ["Something else"], "2026-12-29", "Kurt • Owner");
  assert.equal(calls.length, 0);
});

// ── Transfer to Farrowing Pen ────────────────────────────────────────────

test("isPenTransfer — by name (any case/spacing) + the 7 Days Before column", () => {
  assert.equal(rules.isPenTransfer({ type: "sow", timingKey: "7d-bf", name: "Transfer to Farrowing Pen" }), true);
  assert.equal(rules.isPenTransfer({ type: "sow", timingKey: "7d-bf", name: "  transfer to farrowing pen " }), true);
  assert.equal(rules.isPenTransfer({ type: "sow", timingKey: "10d-bf", name: "Transfer to Farrowing Pen" }), false);
  assert.equal(rules.isPenTransfer({ type: "sow", timingKey: "7d-bf", name: "Deworming" }), false);
});

test("completableFrom — the pen transfer is done from 7 days before farrowing, like any 7 Days Before record", () => {
  const pen = { type: "sow", timingKey: "7d-bf", name: "Transfer to Farrowing Pen", scheduledDate: "2026-12-25" };
  assert.equal(rules.completableFrom(pen, "2027-01-01"), "2026-12-25");
  assert.equal(rules.completableFrom({ ...pen, name: "Deworming" }, "2027-01-01"), "2026-12-25");
});

test("autoPlanPenTransfer — plans it 7 days before the expected farrowing, once", async () => {
  const breeding = {
    id: "b1",
    sow_id: "s1",
    farm_id: "farm-1",
    owner_id: "owner-1",
    expected_farrowing_date: "2027-01-01",
    completed: false,
  };
  let calls = [];
  let exec = { query: async (sql, params) => (calls.push({ sql, params }), { rows: [] }) };
  await rules.autoPlanPenTransfer(exec, breeding, "2026-10-10");
  const insert = calls.find((c) => /INSERT INTO vaccination_records/.test(c.sql));
  assert.ok(insert);
  assert.deepEqual(insert.params, ["farm-1", "owner-1", "s1", "b1", "Transfer to Farrowing Pen", "practice", "7d-bf", "2026-12-25"]);

  // Already planned (e.g. via Apply All): nothing new.
  calls = [];
  exec = { query: async (sql, params) => (calls.push({ sql, params }), { rows: [{ "?column?": 1 }] }) };
  await rules.autoPlanPenTransfer(exec, breeding, "2026-10-10");
  assert.equal(calls.some((c) => /INSERT/.test(c.sql)), false);

  // Window partly passed: today. Fully passed: skipped.
  calls = [];
  exec = { query: async (sql, params) => (calls.push({ sql, params }), { rows: [] }) };
  await rules.autoPlanPenTransfer(exec, breeding, "2026-12-28");
  assert.equal(calls.find((c) => /INSERT/.test(c.sql)).params[7], "2026-12-28");
  calls = [];
  await rules.autoPlanPenTransfer(exec, breeding, "2027-01-01");
  assert.equal(calls.length, 0);
});

test("autoPlanPenCleaning — plans it 10 days before the expected farrowing (before her pen move), once", async () => {
  const breeding = {
    id: "b1",
    sow_id: "s1",
    farm_id: "farm-1",
    owner_id: "owner-1",
    expected_farrowing_date: "2027-01-01",
    completed: false,
  };
  let calls = [];
  let exec = { query: async (sql, params) => (calls.push({ sql, params }), { rows: [] }) };
  await rules.autoPlanPenCleaning(exec, breeding, "2026-10-10");
  const insert = calls.find((c) => /INSERT INTO vaccination_records/.test(c.sql));
  assert.deepEqual(insert.params, ["farm-1", "owner-1", "s1", "b1", "Clean Farrowing Pen", "practice", "10d-bf", "2026-12-22"]);

  // Already planned (or deleted and re-added by hand): nothing new.
  calls = [];
  exec = { query: async (sql, params) => (calls.push({ sql, params }), { rows: [{ "?column?": 1 }] }) };
  await rules.autoPlanPenCleaning(exec, breeding, "2026-10-10");
  assert.equal(calls.some((c) => /INSERT/.test(c.sql)), false);

  // Confirmed late but before her move: today. From her move day: skipped.
  calls = [];
  exec = { query: async (sql, params) => (calls.push({ sql, params }), { rows: [] }) };
  await rules.autoPlanPenCleaning(exec, breeding, "2026-12-24");
  assert.equal(calls.find((c) => /INSERT/.test(c.sql)).params[7], "2026-12-24");
  calls = [];
  await rules.autoPlanPenCleaning(exec, breeding, "2026-12-25");
  assert.equal(calls.length, 0);
});

test("completableFrom — the pen cleaning can be marked from 14 days before farrowing", () => {
  const cleaning = { type: "sow", timingKey: "10d-bf", name: "Clean Farrowing Pen", scheduledDate: "2026-12-22" };
  assert.equal(rules.completableFrom(cleaning, "2027-01-01"), "2026-12-18");
  assert.equal(rules.validateCompletedDate("2026-12-17", cleaning, "2027-01-01", "2026-12-20") !== null, true);
  assert.equal(rules.validateCompletedDate("2026-12-19", cleaning, "2027-01-01", "2026-12-20"), null);
  assert.equal(rules.isPenPrep(cleaning), true);
  assert.equal(rules.isPenPrep({ type: "sow", timingKey: "10d-bf", name: "Deworming" }), false);
});

test("isPenCleaning — by name + the 10 Days Before column; not carried over as 'last cycle's plan'", () => {
  assert.equal(rules.isPenCleaning({ type: "sow", timingKey: "10d-bf", name: " clean farrowing pen " }), true);
  assert.equal(rules.isPenCleaning({ type: "sow", timingKey: "7d-bf", name: "Clean Farrowing Pen" }), false);
});

test("shiftBeforeFarrowingDates — open, dated before-farrowing plans move with the expected date", async () => {
  const calls = [];
  const exec = { query: async (sql, params) => calls.push({ sql, params }) };
  await rules.shiftBeforeFarrowingDates(exec, "b1", 3);
  assert.equal(calls.length, 2);
  assert.match(calls[1].sql, /UPDATE tasks t SET due_date = vr.scheduled_date/);
  assert.match(calls[0].sql, /scheduled_date = scheduled_date \+ \$2::int/);
  assert.match(calls[0].sql, /NOT completed AND scheduled_date IS NOT NULL/);
  assert.equal(calls[0].params[1], 3);
  assert.ok(calls[0].params[2].includes("7d-bf") && !calls[0].params[2].includes("farrowing"));
  calls.length = 0;
  await rules.shiftBeforeFarrowingDates(exec, "b1", 0);
  assert.equal(calls.length, 0);
});

test("Mark Done — the pen transfer: not before its day (no early move); from 7 days before it's allowed", async () => {
  withBreedings([gestation(plus(9))]); // expected farrowing in 9 days → its day is in 2
  const pen = record({ timing_key: "7d-bf", name: "Transfer to Farrowing Pen", category: "practice", scheduled_date: plus(2) });
  let calls = queuePool([{ rows: [pen] }]);
  let res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.some((c) => /UPDATE/.test(c.sql)), false);

  withBreedings([gestation(plus(7))]); // its day is today
  const due = { ...pen, scheduled_date: TODAY };
  queuePool([{ rows: [due] }, { rows: [{ ...due, completed: true, completed_date: TODAY }] }]);
  res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 200);
});

// ── Her last litter's piglet care after she is bred again ────────────────

test("rebred while her piglets still nurse: their piglet care stays open until weaning; her own care of that cycle doesn't", () => {
  const litter = { ...farrowed(20), id: "b1" };
  const rebred = { ...gestation(plus(110)), id: "b2", pregnancy_status: "pending" };
  const state = rules.sowStatusOf([litter, rebred], TODAY);
  assert.equal(state.status, "none");
  assert.equal(state.litter.id, "b1");
  assert.deepEqual(rules.writableCycle({ type: "piglet", breedingId: "b1" }, state), {
    refDate: litter.farrowing_date,
    status: "lactating",
  });
  assert.ok(rules.writableCycle({ type: "sow", breedingId: "b1" }, state).error);
  // Past weaning: nothing of that litter any more.
  const weaned = rules.sowStatusOf([{ ...farrowed(40), id: "b1" }, rebred], TODAY);
  assert.equal(weaned.litter, null);
  assert.ok(rules.writableCycle({ type: "piglet", breedingId: "b1" }, weaned).error);
});

test("rebred while nursing: her own after-farrowing care stays open too — not Flushing, not before-farrowing", () => {
  const litter = { ...farrowed(20), id: "b1" };
  const rebred = { ...gestation(plus(110)), id: "b2", pregnancy_status: "pending" };
  const state = rules.sowStatusOf([litter, rebred], TODAY);
  const open = { refDate: litter.farrowing_date, status: "lactating" };
  for (const timingKey of ["1w-af", "4w-af", "30d-af"]) {
    assert.deepEqual(rules.writableCycle({ type: "sow", breedingId: "b1", timingKey }, state), open, timingKey);
  }
  // Other care dated after farrowing counts too; before farrowing doesn't.
  assert.deepEqual(
    rules.writableCycle({ type: "sow", breedingId: "b1", scheduledDate: plus(-5) }, state),
    open,
  );
  assert.ok(rules.writableCycle({ type: "sow", breedingId: "b1", scheduledDate: plus(-30) }, state).error);
  assert.ok(rules.writableCycle({ type: "sow", breedingId: "b1", timingKey: "7d-bf" }, state).error);
  // Flushing: she's already bred — not needed.
  assert.ok(rules.writableCycle({ type: "sow", breedingId: "b1", timingKey: rules.FLUSHING_KEY }, state).error);
});

test("rebred after weaning: her litter's care stays open until Day 37 — not Flushing", () => {
  const litter = { ...farrowed(20), id: "b1", weaned_on: plus(-1) };
  const rebred = { ...gestation(plus(110)), id: "b2", pregnancy_status: "pending" };
  const state = rules.sowStatusOf([litter, rebred], TODAY);
  assert.equal(state.litter.id, "b1");
  assert.equal(rules.writableCycle({ type: "piglet", breedingId: "b1" }, state).error, undefined);
  assert.equal(rules.writableCycle({ type: "sow", breedingId: "b1", timingKey: "4w-af" }, state).error, undefined);
  assert.ok(rules.writableCycle({ type: "sow", breedingId: "b1", timingKey: "35d-af" }, state).error);
});

test("Record as done on an ended cycle: care given but never ticked can still be recorded (with its date)", async () => {
  withBreedings([{ ...farrowed(60), id: "b1" }]);
  const calls = queuePool([
    { rows: [record({ scheduled_date: plus(-50) })] },
    { rows: [{ completed: true, farrowing_date: plus(-60), expected_farrowing_date: plus(-61) }] },
    { rows: [record({ completed: true, completed_date: plus(-50) })] },
  ]);
  const res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: { completedDate: plus(-50) } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.find((c) => /UPDATE/.test(c.sql)).params[0], plus(-50));
});

test("Record as done: never on a cycle that is still running (not ended)", async () => {
  // Awaiting a pregnancy check: her current cycle isn't over.
  withBreedings([{ ...gestation(), pregnancy_status: "pending" }]);
  const calls = queuePool([
    { rows: [record()] },
    { rows: [{ completed: false, farrowing_date: null, expected_farrowing_date: plus(20) }] },
  ]);
  const res = makeRes();
  await completeRecord({ ...REQ, params: { id: "v1" }, body: {} }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(calls.some((c) => /UPDATE/.test(c.sql)), false);
});

// ── One cycle at a time: weaning ─────────────────────────────────────────

test("nursingBreedError — bred only after her litter is weaned (or 37 days after farrowing)", () => {
  const litter = { farrowing_date: plus(-20), born_alive: 10, weaned_on: null };
  // Still nursing: record the weaning first.
  assert.equal(rules.nursingBreedError(litter, TODAY).reason, "STILL_NURSING");
  // Weaned: on or after that day is fine, before it isn't.
  const weaned = { ...litter, weaned_on: plus(-3) };
  assert.equal(rules.nursingBreedError(weaned, plus(-3)), null);
  assert.equal(rules.nursingBreedError(weaned, plus(-4)).reason, "BEFORE_WEANING");
  // 37 days after farrowing: her litter's time is over.
  assert.equal(rules.nursingBreedError({ ...litter, farrowing_date: plus(-40) }, TODAY), null);
  // No live piglets: nothing to wean.
  assert.equal(rules.nursingBreedError({ ...litter, born_alive: 0 }, TODAY), null);
  assert.equal(rules.nursingBreedError(null, TODAY), null);
});

test("sowStatusOf — weaning ends her After Farrowing stage; her litter's care (and Flushing) stays open", () => {
  assert.equal(rules.sowStatusOf([farrowed(20)], TODAY).status, "lactating");
  const weaned = rules.sowStatusOf([{ ...farrowed(20), id: "b1", weaned_on: plus(-1) }], TODAY);
  assert.equal(weaned.status, "none");
  assert.equal(weaned.litter.id, "b1");
  assert.equal(rules.writableCycle({ type: "piglet", breedingId: "b1" }, weaned).error, undefined);
  assert.equal(rules.writableCycle({ type: "sow", breedingId: "b1", timingKey: "35d-af" }, weaned).error, undefined);
  // Past Day 37: view only.
  const late = rules.sowStatusOf([{ ...farrowed(40), id: "b1", weaned_on: plus(-15) }], TODAY);
  assert.equal(late.litter, null);
});

test("Weaning: a farm event — can be marked done any day after she farrowed", () => {
  const weaning = { type: "sow", timingKey: "30d-af", name: "Weaning", scheduledDate: plus(10) };
  assert.equal(rules.isWeaningPlan(weaning), true);
  assert.equal(rules.isWeaningPlan({ ...weaning, name: "Deworming" }), false);
  assert.equal(rules.completableFrom(weaning, plus(-20)), plus(-19));
  assert.equal(rules.validateCompletedDate(plus(-5), weaning, plus(-20), TODAY), null);
  // Any other plan: never before its planned day.
  assert.match(rules.validateCompletedDate(plus(-5), { ...weaning, name: "Deworming" }, plus(-20), TODAY), /before/);
});

test("autoPlanWeaning — one Weaning, 30 days after farrowing; none without live piglets", async () => {
  const calls = [];
  const exec = { query: async (sql, params) => (calls.push({ sql, params }), { rows: [] }) };
  await rules.autoPlanWeaning(exec, "b1", "2026-10-01", 9);
  const insert = calls.find((c) => /INSERT INTO vaccination_records/.test(c.sql));
  assert.ok(insert, "planned");
  assert.deepEqual(insert.params, ["b1", "Weaning", "practice", "30d-af", "2026-10-31"]);
  // Already planned: not twice.
  const again = [];
  await rules.autoPlanWeaning({ query: async (sql) => (again.push(sql), { rows: [{ x: 1 }] }) }, "b1", "2026-10-01", 9);
  assert.equal(again.some((s) => /INSERT/.test(s)), false);
  // No live piglets: an open one is removed, nothing planned.
  const none = [];
  await rules.autoPlanWeaning({ query: async (sql) => (none.push(sql), { rows: [] }) }, "b1", "2026-10-01", 0);
  assert.ok(none.some((s) => /DELETE FROM vaccination_records/.test(s)));
  assert.equal(none.some((s) => /INSERT/.test(s)), false);
});

test("Weaning is planned at confirmation (no date — waits for farrowing), once", async () => {
  const calls = [];
  const breeding = { id: "b1", farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1", completed: false };
  await rules.autoPlanWeaningPending({ query: async (sql, params) => (calls.push({ sql, params }), { rows: [] }) }, breeding);
  const insert = calls.find((c) => /INSERT INTO vaccination_records/.test(c.sql));
  assert.ok(insert, "planned");
  assert.match(insert.sql, /NULL, false, false/);
  assert.deepEqual(insert.params.slice(3), ["b1", "Weaning", "practice", "30d-af"]);
  // Already there: not twice.
  const again = [];
  await rules.autoPlanWeaningPending({ query: async (sql) => (again.push(sql), { rows: [{ x: 1 }] }) }, breeding);
  assert.equal(again.some((s) => /INSERT/.test(s)), false);
});

test("Weaning is locked like the pen plans (never edited or deleted), and never carried over", () => {
  const weaning = { type: "sow", timingKey: "30d-af", name: "Weaning" };
  assert.equal(rules.isLockedPlan(weaning), true);
  assert.equal(rules.isLockedPlan({ type: "sow", timingKey: "10d-bf", name: "Clean Farrowing Pen" }), true);
  assert.equal(rules.isLockedPlan({ ...weaning, name: "Deworming" }), false);
  assert.equal(rules.lockedPlanMessage(weaning), rules.WEANING_LOCKED);
  assert.equal(rules.lockedPlanMessage({ type: "sow", timingKey: "10d-bf", name: "Clean Farrowing Pen" }), rules.PEN_PREP_LOCKED);
  // Previous cycle's plan: Weaning isn't suggested, and an automatic Weaning
  // on this cycle doesn't hide the suggestions.
  const previous = [weaning, { type: "sow", timingKey: "4w-af", name: "Hog Cholera Vaccine", category: "vaccine" }];
  const items = rules.previousPlanSuggestions(previous, [weaning], plus(60), TODAY);
  assert.deepEqual(items.map((i) => i.name), ["Hog Cholera Vaccine"]);
});

test("planned care: a caretaker marks it done only when it's given to them (else the Owner's / the other caretaker's)", async () => {
  const caretakerRow = { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] };
  const sowRow = { rows: [{ farm_id: "farm-1", archived: false }] };
  const req = { user: { uid: "cg-1" }, userProfile: { displayName: "Ana" }, params: { id: "v1" }, body: {} };

  // Not given to anyone: the Owner's.
  let calls = queuePool([caretakerRow, { rows: [record({ timing_key: "x" })] }, sowRow]);
  let res = makeRes();
  await completeMyRecord(req, res);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /Owner does this/);
  assert.equal(calls.some((c) => /UPDATE/.test(c.sql)), false);

  // Given to another caretaker: theirs.
  calls = queuePool([
    caretakerRow,
    { rows: [record({ linked_task: { id: "t1", assigned_to: "c2", assignee_name: "Maria", completed: false } })] },
    sowRow,
  ]);
  res = makeRes();
  await completeMyRecord(req, res);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /given to Maria/);
  assert.equal(calls.some((c) => /UPDATE/.test(c.sql)), false);
});
