// Guided pregnancy check — heat check windows, suggestions and endpoints.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { validateCheck, checkStatusOf, heatCheckReminderOf, windowsOf } = require("../src/utils/pregnancyCheck");
const { recordCheck, recordMyCheck, deleteCheck, listChecks } = require("../src/controllers/pregnancyCheckController");
const { manilaToday } = require("../src/utils/gestation");

const PENDING = { breedingDate: "2026-10-01", pregnancyStatus: "pending", completed: false };
const no = (checkDate) => ({ checkDate, result: "no-heat" });

test("windows: Day 18–24 and Day 38–45", () => {
  assert.deepEqual(windowsOf("2026-10-01"), {
    first: { from: "2026-10-19", to: "2026-10-25" },
    second: { from: "2026-11-08", to: "2026-11-15" },
  });
});

test("validateCheck: only while waiting; heat checks from Day 18, ultrasound from Day 25; results fit the method", () => {
  const ok = { method: "boar", result: "no-heat", checkDate: "2026-10-20" };
  assert.equal(validateCheck(ok, PENDING, "2026-10-20"), null);
  assert.match(validateCheck(ok, { ...PENDING, pregnancyStatus: "confirmed" }, "2026-10-20"), /isn't waiting/);
  assert.match(validateCheck({ ...ok, checkDate: "2026-10-10" }, PENDING, "2026-10-20"), /Day 18/);
  assert.match(validateCheck({ ...ok, checkDate: "2026-10-21" }, PENDING, "2026-10-20"), /future/);
  assert.match(validateCheck({ ...ok, result: "pregnant" }, PENDING, "2026-10-20"), /heat, no-heat/);
  assert.match(
    validateCheck({ method: "back-pressure+boar", result: "pregnant", checkDate: "2026-10-22" }, PENDING, "2026-10-30"),
    /result must be one of/
  );
  assert.equal(
    validateCheck({ method: "back-pressure+boar", result: "no-heat", checkDate: "2026-10-22" }, PENDING, "2026-10-30"),
    null
  );
  // A scan before Day 25 can be saved (the form warns); Day 18 is still the earliest.
  assert.equal(
    validateCheck({ method: "ultrasound", result: "pregnant", checkDate: "2026-10-22" }, PENDING, "2026-10-30"),
    null
  );
  assert.match(
    validateCheck({ method: "ultrasound", result: "pregnant", checkDate: "2026-10-10" }, PENDING, "2026-10-30"),
    /Day 18/
  );
  assert.equal(
    validateCheck({ method: "ultrasound", result: "pregnant", checkDate: "2026-10-27" }, PENDING, "2026-10-30"),
    null
  );
  assert.match(validateCheck({ method: "x", result: "heat", checkDate: "2026-10-20" }, PENDING, "2026-10-20"), /method/);
});

test("checkStatusOf: the phases through both windows", () => {
  const phase = (checks, today) => checkStatusOf("2026-10-01", checks, today).phase;
  assert.equal(phase([], "2026-10-10"), "before-first");
  assert.equal(phase([], "2026-10-20"), "first-due");
  assert.equal(phase([no("2026-10-20")], "2026-10-22"), "waiting-second");
  assert.equal(phase([], "2026-10-30"), "first-missed");
  assert.equal(phase([no("2026-10-20")], "2026-11-10"), "second-due");
  assert.equal(phase([no("2026-10-20")], "2026-11-20"), "second-missed");
  assert.equal(phase([no("2026-10-20"), no("2026-11-09")], "2026-11-10"), "no-return");
});

test("checkStatusOf: suggestions — heat or not pregnant → unsuccessful; scan pregnant / no return → confirm", () => {
  const s = (checks) => checkStatusOf("2026-10-01", checks, "2026-11-10").suggestion;
  assert.equal(s([{ checkDate: "2026-10-21", result: "heat" }]), "unsuccessful");
  assert.equal(s([{ checkDate: "2026-10-28", result: "not-pregnant" }]), "unsuccessful");
  assert.equal(s([{ checkDate: "2026-10-28", result: "pregnant" }]), "confirm");
  assert.equal(s([no("2026-10-20"), no("2026-11-09")]), "confirm");
  assert.equal(s([no("2026-10-20")]), null);
  // The latest decisive result wins (a later scan after a doubtful heat check).
  assert.equal(s([{ checkDate: "2026-10-20", result: "heat" }, { checkDate: "2026-10-28", result: "pregnant" }]), "confirm");
});

test("heatCheckReminderOf: one key per window per attempt", () => {
  assert.equal(heatCheckReminderOf("b1", "2026-10-01", [], "2026-10-20").eventKey, "heatCheckDue:b1:2026-10-01");
  assert.equal(heatCheckReminderOf("b1", "2026-10-01", [no("2026-10-20")], "2026-11-10").type, "secondHeatCheckDue");
  assert.equal(heatCheckReminderOf("b1", "2026-10-01", [], "2026-10-10"), null);
});

// ── Endpoints ────────────────────────────────────────────────────────────

function stubDb(routes) {
  const calls = [];
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    for (const [re, resp] of routes) if (re.test(sql)) return typeof resp === "function" ? resp(sql, params) : resp;
    return { rows: [], rowCount: 0 };
  };
  return calls;
}
const makeRes = () => ({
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
});

// Bred 20 days ago (in her 1st window).
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const TODAY = manilaToday();
const BRED = addDays(TODAY, -20);
const BREEDING = {
  id: "b1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  sow_id: "s1",
  sow_number: "BELLA",
  breeding_date: BRED,
  pregnancy_status: "pending",
  completed: false,
};
const savedRow = (p) => ({
  id: "pc1",
  farm_id: p[0],
  breeding_id: p[1],
  sow_id: p[2],
  attempt_date: p[3],
  check_date: p[4],
  method: p[5],
  result: p[6],
  notes: p[7],
  checked_by_uid: p[8],
  checked_by_role: p[9],
  checked_by_name: p[10],
  created_at: null,
});
const routes = (extra = []) => [
  ...extra,
  [/FROM breedings WHERE id/, { rows: [BREEDING] }],
  [/INSERT INTO pregnancy_checks/, (_s, p) => ({ rows: [savedRow(p)] })],
  [/FROM pregnancy_checks WHERE breeding_id/, { rows: [] }],
  [/./, { rows: [], rowCount: 0 }],
];

test("recordCheck (Owner): saves the check for this attempt and returns her status; never touches the breeding", async () => {
  const calls = stubDb(routes());
  const res = makeRes();
  await recordCheck(
    {
      params: { id: "b1" },
      farmId: "farm-1",
      user: { uid: "owner-1" },
      userProfile: { displayName: "Kurt" },
      body: { method: "boar", result: "no-heat" },
    },
    res
  );
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.check.day, 20);
  assert.equal(res.body.check.attemptDate, BRED);
  assert.equal(res.body.check.checkDate, TODAY);
  assert.equal(res.body.check.checkedByName, "Kurt");
  assert.equal(res.body.check.checkedByRole, "Owner");
  assert.equal(res.body.status.phase, "first-due"); // the stub returns no saved checks for the status
  assert.equal(calls.some((c) => /UPDATE breedings/.test(c.sql)), false);
});

test("recordCheck: 404 for another farm's breeding; 400 for a bad check", async () => {
  stubDb(routes());
  let res = makeRes();
  await recordCheck({ params: { id: "b1" }, farmId: "farm-2", user: { uid: "o" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
  res = makeRes();
  await recordCheck(
    { params: { id: "b1" }, farmId: "farm-1", user: { uid: "owner-1" }, body: { method: "boar", result: "pregnant" } },
    res
  );
  assert.equal(res.statusCode, 400);
});

test("recordMyCheck (Caretaker): any sow of their farm; the Owner is told (heatCheckRecorded)", async () => {
  const caretaker = [
    /FROM caretakers WHERE caretaker_uid/,
    { rows: [{ id: "c1", farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
  ];
  let calls = stubDb(routes([caretaker, [/SELECT farm_id, archived FROM sows/, { rows: [{ farm_id: "farm-1", archived: false }] }]]));
  let res = makeRes();
  const req = {
    params: { id: "b1" },
    user: { uid: "ct-1" },
    userProfile: { displayName: "Juan" },
    body: { method: "back-pressure", result: "heat" },
  };
  await recordMyCheck(req, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.check.checkedByRole, "Caretaker");
  const notice = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notice);
  assert.match(notice.sql, /heatCheckRecorded/);
  assert.equal(notice.params[1], "owner-1");
  assert.deepEqual(JSON.parse(notice.params[4]), {
    caretakerName: "Juan",
    sowNumber: "BELLA",
    method: "back-pressure",
    result: "heat",
    day: 20,
  });

  // Another farm's sow: not found.
  calls = stubDb(routes([caretaker, [/SELECT farm_id, archived FROM sows/, { rows: [{ farm_id: "farm-2", archived: false }] }]]));
  res = makeRes();
  await recordMyCheck(req, res);
  assert.equal(res.statusCode, 404);
  assert.equal(calls.some((c) => /INSERT INTO pregnancy_checks/.test(c.sql)), false);

  // Given to another caretaker: still recordable — a heat check is an
  // observation; recording it completes that task (whoever had it).
  calls = stubDb(routes([
    caretaker,
    [/SELECT farm_id, archived FROM sows/, { rows: [{ farm_id: "farm-1", archived: false }] }],
  ]));
  res = makeRes();
  await recordMyCheck(req, res);
  assert.notEqual(res.statusCode, 403);
  assert.equal(calls.some((c) => /FROM tasks ts+LEFT JOIN caretakers c/.test(c.sql)), false);
});

test("deleteCheck / listChecks: farm-scoped", async () => {
  let calls = stubDb([[/DELETE FROM pregnancy_checks/, { rowCount: 1 }]]);
  let res = makeRes();
  await deleteCheck({ params: { checkId: "pc1" }, farmId: "farm-1" }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls[0].params, ["pc1", "farm-1"]);

  stubDb([[/./, { rowCount: 0, rows: [] }]]);
  res = makeRes();
  await deleteCheck({ params: { checkId: "pc1" }, farmId: "farm-1" }, res);
  assert.equal(res.statusCode, 404);

  stubDb([
    [
      /FROM pregnancy_checks WHERE farm_id/,
      { rows: [savedRow(["farm-1", "b1", "s1", "2026-10-01", "2026-10-20", "boar", "no-heat", "", "o", "Owner", "Kurt"])] },
    ],
  ]);
  res = makeRes();
  await listChecks({ farmId: "farm-1" }, res);
  assert.equal(res.body.checks[0].day, 19);
});
