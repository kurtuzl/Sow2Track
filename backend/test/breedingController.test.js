// breedingController (PostgreSQL) behavior tests. Same stubbing approach as
// sowController.test.js: pool.query is a response queue consumed in call
// order for non-transactional calls; pool.connect() returns a fake
// transaction client (its own response queue) for transactional handlers.
// No real database connection is made — this controller is pure PostgreSQL
// now.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  listBreedings,
  getMyBreedings,
  createBreeding,
  updateBreeding,
  confirmPregnancy,
  markUnsuccessful,
  rebreed,
  deleteBreeding,
  farrowBreeding,
  deleteFarrowingRecord,
  setFarrowingHandler,
  farrowMyBreeding,
  filterMyBreedings,
  isFarrowableByCaretaker,
  actualGestationDays,
  buildFarrowedBy,
  buildOwnerNotification,
  buildCaretakerNotification,
  recordWeaning,
} = require("../src/controllers/breedingController");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };

function queuePool(responses) {
  let i = 0;
  const calls = [];
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    const next = responses[i++];
    if (next instanceof Error) throw next;
    return next;
  };
  return calls;
}

function queueTransaction(clientResponses) {
  let i = 0;
  const calls = [];
  const client = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      const next = clientResponses[i++];
      if (next instanceof Error) throw next;
      return next ?? {};
    },
    release: () => {},
  };
  pool.connect = async () => client;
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

function uniqueViolation() {
  const err = new Error('duplicate key value violates unique constraint "uq_one_active_breeding_per_sow"');
  err.code = "23505";
  return err;
}

function foreignKeyViolation() {
  const err = new Error("violates foreign key constraint");
  err.code = "23503";
  return err;
}

const BREEDING_ROW = {
  id: "b1",
  sow_id: "s1",
  sow_number: "SOW-01",
  breed: "Yorkshire",
  breeding_date: "2026-01-01",
  gestation_days: 114,
  expected_farrowing_date: "2026-04-25",
  boar_id: "bo1",
  notes: "",
  pregnancy_status: "pending",
  breeding_attempts: [{ date: "2026-01-01", boarId: "bo1", result: "pending" }],
  completed: false,
  farrowing_date: null,
  total_born: null,
  born_alive: null,
  stillborn: null,
  mummified: null,
  farrowing_notes: "",
  farrowed_by_role: null,
  farrowed_by_user_id: null,
  farrowed_by_name: null,
  farm_id: "farm-1",
  owner_id: "owner-1",
  created_at: new Date("2026-01-01T00:00:00.000Z"),
};

// ── Pure helpers ─────────────────────────────────────────────────────────

test("isFarrowableByCaretaker — same farm, AND the Owner gave them this farrowing (only then)", () => {
  const far = { farm_id: "farm-1", farrowing_caretaker_id: "c1", completed: false, pregnancy_status: "confirmed", expected_farrowing_date: "2099-01-01" };
  const sow = { farm_id: "farm-1", archived: false };
  const caretaker = { id: "c1", farm_id: "farm-1" };
  assert.equal(isFarrowableByCaretaker(far, sow, caretaker), true);
  // Not picked, and not yet close: the Owner (or the picked one) records it.
  assert.equal(isFarrowableByCaretaker({ ...far, farrowing_caretaker_id: null }, sow, caretaker), false);
  assert.equal(isFarrowableByCaretaker({ ...far, farrowing_caretaker_id: "c2" }, sow, caretaker), false);
  // Even close to farrowing (or late): still only the one given it (or the Owner).
  assert.equal(isFarrowableByCaretaker({ ...far, farrowing_caretaker_id: null, expected_farrowing_date: "2000-01-01" }, sow, caretaker), false);
  assert.equal(isFarrowableByCaretaker({ ...far, farm_id: "farm-2" }, sow, caretaker), false);
  assert.equal(isFarrowableByCaretaker(far, { farm_id: "farm-2", archived: false }, caretaker), false);
  assert.equal(isFarrowableByCaretaker(far, { farm_id: "farm-1", archived: true }, caretaker), false);
  assert.equal(isFarrowableByCaretaker(null, sow, caretaker), false);
});

test("filterMyBreedings — only breedings for a sow in mySowIds", () => {
  const mySowIds = new Set(["s1", "s3"]);
  const breedings = [{ id: "b1", sowId: "s1" }, { id: "b2", sowId: "s2" }, { id: "b3", sowId: "s3" }];
  assert.deepEqual(filterMyBreedings(breedings, mySowIds).map((b) => b.id), ["b1", "b3"]);
});

test("actualGestationDays — whole UTC days between two YYYY-MM-DD dates", () => {
  assert.equal(actualGestationDays("2026-01-01", "2026-04-25"), 114);
});

test("buildFarrowedBy — prefers displayName, falls back to email, then role", () => {
  assert.deepEqual(buildFarrowedBy("Owner", "u1", { displayName: "Kurt", email: "k@x.com" }), {
    role: "Owner",
    userId: "u1",
    name: "Kurt",
  });
  assert.equal(buildFarrowedBy("Owner", "u1", { email: "k@x.com" }).name, "k@x.com");
  assert.equal(buildFarrowedBy("Caretaker", "u1", null).name, "Caretaker");
});

test("buildOwnerNotification — farrowingRecorded payload shape; null for other types", () => {
  assert.deepEqual(
    buildOwnerNotification("farrowingRecorded", {
      sowId: "s1",
      breedingId: "b1",
      caretakerName: "Ana",
      sowNumber: "SOW-01",
      bornAlive: 8,
      totalBorn: 9,
    }),
    {
      type: "farrowingRecorded",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: null,
      data: { caretakerName: "Ana", sowNumber: "SOW-01", bornAlive: 8, totalBorn: 9 },
    }
  );
  assert.equal(buildOwnerNotification("taskAssigned", {}), null);
});

test("buildCaretakerNotification — farrowingRecordedByOwner payload shape; null for other types", () => {
  assert.deepEqual(
    buildCaretakerNotification("farrowingRecordedByOwner", {
      sowId: "s1",
      breedingId: "b1",
      sowNumber: "SOW-01",
      bornAlive: 8,
      totalBorn: 9,
    }),
    {
      type: "farrowingRecordedByOwner",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: "SOW-01", bornAlive: 8, totalBorn: 9 },
    }
  );
  assert.equal(buildCaretakerNotification("farrowingRecorded", {}), null);
});

test("buildCaretakerNotification — breedingRecordedByOwner payload shape carries expectedFarrowingDate", () => {
  assert.deepEqual(
    buildCaretakerNotification("breedingRecordedByOwner", {
      sowId: "s1",
      breedingId: "b1",
      sowNumber: "SOW-01",
      expectedFarrowingDate: "2026-04-25",
    }),
    {
      type: "breedingRecordedByOwner",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: "SOW-01", expectedFarrowingDate: "2026-04-25" },
    }
  );
});

test("buildCaretakerNotification — pregnancyConfirmedByOwner / gestationReopenedByOwner share the minimal shape", () => {
  assert.deepEqual(
    buildCaretakerNotification("pregnancyConfirmedByOwner", { sowId: "s1", breedingId: "b1", sowNumber: "SOW-01" }),
    {
      type: "pregnancyConfirmedByOwner",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: "SOW-01" },
    }
  );
  assert.equal(
    buildCaretakerNotification("gestationReopenedByOwner", { sowId: "s1", breedingId: "b1", sowNumber: "SOW-01" })
      .type,
    "gestationReopenedByOwner"
  );
});

test("buildCaretakerNotification — breedingRemovedByOwner always omits breedingId (row already deleted)", () => {
  assert.deepEqual(
    buildCaretakerNotification("breedingRemovedByOwner", { sowId: "s1", breedingId: "b1", sowNumber: "SOW-01" }),
    {
      type: "breedingRemovedByOwner",
      sowId: "s1",
      breedingId: null,
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: "SOW-01" },
    }
  );
});

test("buildCaretakerNotification — breedingUpdatedByOwner / rebreedingRecordedByOwner carry expectedFarrowingDate", () => {
  assert.deepEqual(
    buildCaretakerNotification("breedingUpdatedByOwner", {
      sowId: "s1",
      breedingId: "b1",
      sowNumber: "SOW-01",
      expectedFarrowingDate: "2026-04-25",
    }),
    {
      type: "breedingUpdatedByOwner",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: "SOW-01", expectedFarrowingDate: "2026-04-25" },
    }
  );
  assert.equal(
    buildCaretakerNotification("rebreedingRecordedByOwner", {
      sowId: "s1",
      breedingId: "b1",
      sowNumber: "SOW-01",
      expectedFarrowingDate: "2026-06-01",
    }).type,
    "rebreedingRecordedByOwner"
  );
});

test("buildCaretakerNotification — breedingUnsuccessfulByOwner shares the minimal shape", () => {
  assert.deepEqual(
    buildCaretakerNotification("breedingUnsuccessfulByOwner", { sowId: "s1", breedingId: "b1", sowNumber: "SOW-01" }),
    {
      type: "breedingUnsuccessfulByOwner",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: "SOW-01" },
    }
  );
});

// ── listBreedings / getMyBreedings ──────────────────────────────────────

test("listBreedings — scoped to farmId, serialized including actualGestationDays", async () => {
  queuePool([
    {
      rows: [
        { ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-25", pregnancy_status: "confirmed" },
      ],
    },
  ]);
  const res = makeRes();

  await listBreedings({ farmId: "farm-1" }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breedings[0].actualGestationDays, 114);
});

test("listBreedings — 500 on database failure", async () => {
  queuePool([new Error("connection lost")]);
  const res = makeRes();
  await listBreedings({ farmId: "farm-1" }, res);
  assert.equal(res.statusCode, 500);
});

test("getMyBreedings — 404 when no active caretaker relationship", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await getMyBreedings({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 404);
});

test("getMyBreedings — 200 with breedings for the caller's assigned sows", async () => {
  queuePool([{ rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] }, { rows: [BREEDING_ROW] }]);
  const res = makeRes();
  await getMyBreedings({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breedings[0].id, "b1");
});

// ── createBreeding ───────────────────────────────────────────────────────

test("createBreeding — 400 when required fields are missing", async () => {
  const res = makeRes();
  await createBreeding({ ...REQ, body: { sowId: "s1" } }, res);
  assert.equal(res.statusCode, 400);
});

test("createBreeding — 400 on a malformed breedingDate", async () => {
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "01/01/2026", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 400);
});

test("createBreeding — 404 when the sow is not found", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-01", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 404);
});

test("createBreeding — 400 on invalid gestationDays", async () => {
  queuePool([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }]);
  const res = makeRes();
  await createBreeding(
    {
      ...REQ,
      body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-01", boarId: "bo1", gestationDays: 999 },
    },
    res
  );
  assert.equal(res.statusCode, 400);
});

test("createBreeding — 409 when the sow already has an active breeding (pre-check)", async () => {
  queuePool([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }, { rows: [{ last: null }] }, { rows: [] }, { rows: [{ x: 1 }] }]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-01", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 409);
});

test("createBreeding — 404 when the boar is not found", async () => {
  queuePool([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] }, { rows: [{ last: null }] }, { rows: [] }, { rows: [] }, { rows: [] }]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-01", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 404);
});

test("createBreeding — 409 when the boar is archived", async () => {
  queuePool([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ last: null }] }, // no earlier farrowing
    { rows: [] }, // no litter still nursing
    { rows: [] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", archived: true }] },
  ]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-01", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 409);
});

test("createBreeding — 201 on success", async () => {
  const calls = queuePool([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ last: null }] }, // no earlier farrowing
    { rows: [] }, // no litter still nursing
    { rows: [] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", archived: false }] },
    { rows: [BREEDING_ROW] },
    { rows: [{ assigned_to: null }] }, // sow lookup — no caretaker, no notify
  ]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-01", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.breeding.sowId, "s1");
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("createBreeding — a new breeding has no farrower yet: nobody else is told", async () => {
  const calls = queuePool([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ last: null }] }, // no earlier farrowing
    { rows: [] }, // no litter still nursing
    { rows: [] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", archived: false }] },
    { rows: [BREEDING_ROW] },
  ]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-01", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 201);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("createBreeding — for another farm's sow never reaches the notify step (checkSow 404s first)", async () => {
  const calls = queuePool([{ rows: [{ farm_id: "farm-2", owner_id: "owner-2" }] }]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-01", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 404);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("createBreeding — 409 via the DB's unique constraint as a race-safety fallback", async () => {
  queuePool([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ last: null }] }, // no earlier farrowing
    { rows: [] }, // no litter still nursing
    { rows: [] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", archived: false }] },
    uniqueViolation(),
  ]);
  const res = makeRes();
  await createBreeding(
    { ...REQ, body: { sowId: "s1", sowNumber: "SOW-01", breedingDate: "2026-01-01", boarId: "bo1" } },
    res
  );
  assert.equal(res.statusCode, 409);
});

// ── updateBreeding ───────────────────────────────────────────────────────

test("updateBreeding — 404 when not found", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("updateBreeding — 400 on malformed breedingDate", async () => {
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: "bad" } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateBreeding — plain field edit (no farrowingDate) runs a single-query transaction", async () => {
  queuePool([{ rows: [BREEDING_ROW] }]);
  const calls = queueTransaction([{}, { rows: [{ ...BREEDING_ROW, breed: "Landrace" }] }, {}]);
  const res = makeRes();

  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breed: "Landrace" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breeding.breed, "Landrace");
  assert.equal(calls[0].sql, "BEGIN");
  assert.equal(calls[calls.length - 1].sql, "COMMIT");
});

test("updateBreeding — a farrowing-record edit also resyncs previousGestationDays", async () => {
  const poolCalls = queuePool([
    { rows: [{ ...BREEDING_ROW, completed: true }] },
    { rows: [{ assigned_to: null }] }, // meaningful farrowing-record edit — sow lookup, no caretaker
  ]);
  queueTransaction([
    {}, // BEGIN
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-20", total_born: 10, born_alive: 10, stillborn: 0, mummified: 0 }] }, // UPDATE breedings
    { rows: [{ manual_previous_gestation_days: 114 }] }, // sync: SELECT sows
    { rows: [] }, // sync: SELECT breedings
    {}, // sync: UPDATE sows
    {}, // COMMIT
  ]);
  const res = makeRes();

  await updateBreeding(
    {
      params: { id: "b1" },
      ...REQ,
      body: { farrowingDate: "2026-04-20", totalBorn: 10, bornAlive: 10, stillborn: 0, mummified: 0 },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breeding.farrowingDate, "2026-04-20");
  assert.equal(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateBreeding — a meaningful farrowing-record edit (litter numbers changed) tells the caretaker picked to farrow her", async () => {
  const poolCalls = queuePool([
    { rows: [{ ...BREEDING_ROW, farrowing_caretaker_id: "c1", completed: true, farrowing_date: "2026-04-20", total_born: 9, born_alive: 8, stillborn: 1, mummified: 0 }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-20", total_born: 10, born_alive: 9, stillborn: 1, mummified: 0 }] },
    { rows: [{ manual_previous_gestation_days: 114 }] },
    { rows: [] },
    {},
    {},
  ]);
  const res = makeRes();

  await updateBreeding(
    {
      params: { id: "b1" },
      ...REQ,
      body: { farrowingDate: "2026-04-20", totalBorn: 10, bornAlive: 9, stillborn: 1, mummified: 0 },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  const notifyCall = poolCalls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "breedingUpdatedByOwner");
  assert.equal(notifyCall.params[2], "c1");
});

test("updateBreeding — re-sending the identical farrowing numbers is a no-op, sends no notification", async () => {
  const poolCalls = queuePool([
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-20", total_born: 10, born_alive: 10, stillborn: 0, mummified: 0 }] },
  ]);
  queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-20", total_born: 10, born_alive: 10, stillborn: 0, mummified: 0 }] },
    { rows: [{ manual_previous_gestation_days: 114 }] },
    { rows: [] },
    {},
    {},
  ]);
  const res = makeRes();

  await updateBreeding(
    {
      params: { id: "b1" },
      ...REQ,
      body: { farrowingDate: "2026-04-20", totalBorn: 10, bornAlive: 10, stillborn: 0, mummified: 0 },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateBreeding — meaningful basic-info edit (breedingDate changed) tells the caretaker picked to farrow her", async () => {
  const poolCalls = queuePool([
    { rows: [{ ...BREEDING_ROW, farrowing_caretaker_id: "c1" }] },
    { rows: [{ last: null }] }, // no earlier farrowing
    { rows: [] }, // no litter still nursing
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  queueTransaction([{}, { rows: [{ ...BREEDING_ROW, breeding_date: "2026-02-01" }] }, {}]);
  const res = makeRes();

  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-02-01" } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = poolCalls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "breedingUpdatedByOwner");
  assert.equal(notifyCall.params[2], "c1");
});

test("updateBreeding — re-sending the identical breedingDate is a no-op, sends no notification", async () => {
  const poolCalls = queuePool([{ rows: [BREEDING_ROW] }]);
  queueTransaction([{}, { rows: [BREEDING_ROW] }, {}]);
  const res = makeRes();

  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: BREEDING_ROW.breeding_date } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateBreeding — a notes-only edit is not meaningful, sends no notification", async () => {
  const poolCalls = queuePool([{ rows: [BREEDING_ROW] }]);
  queueTransaction([{}, { rows: [{ ...BREEDING_ROW, notes: "checked twice" }] }, {}]);
  const res = makeRes();

  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { notes: "checked twice" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateBreeding — 404 when the new boarId doesn't resolve", async () => {
  queuePool([{ rows: [BREEDING_ROW] }, { rows: [] }]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { boarId: "ghost" } }, res);
  assert.equal(res.statusCode, 404);
});

// ── confirmPregnancy / markUnsuccessful ─────────────────────────────────

test("confirmPregnancy — 404 when not found", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await confirmPregnancy({ params: { id: "b1" }, ...REQ }, res);
  assert.equal(res.statusCode, 404);
});

test("confirmPregnancy — confirms and sets sow status to In Gestation (transactional)", async () => {
  const poolCalls = queuePool([
    { rows: [BREEDING_ROW] },
    { rows: [{ assigned_to: null }] }, // sow lookup — no caretaker, no notify
  ]);
  const calls = queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] },
    {},
    {},
  ]);
  const res = makeRes();

  await confirmPregnancy({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breeding.pregnancyStatus, "confirmed");
  assert.match(calls[2].sql, /UPDATE sows SET status/);
  assert.deepEqual(calls[2].params, ["In Gestation", "s1", "farm-1"]);
  assert.equal(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("confirmPregnancy — plans Transfer to Farrowing Pen (7 days before) in the same transaction", async () => {
  const efd = require("../src/utils/vaccinationRules").addDays(require("../src/utils/gestation").manilaToday(), 60);
  queuePool([{ rows: [BREEDING_ROW] }, { rows: [{ assigned_to: null }] }]);
  const calls = queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed", expected_farrowing_date: efd, farm_id: "farm-1", owner_id: "owner-1" }] },
    {}, // setSowStatus
    { rows: [] }, // already planned? no
    {}, // INSERT
  ]);
  const res = makeRes();
  await confirmPregnancy({ params: { id: "b1" }, ...REQ }, res);
  assert.equal(res.statusCode, 200);
  const insert = calls.find((c) => /INSERT INTO vaccination_records/.test(c.sql));
  assert.ok(insert, "pen transfer planned");
  assert.equal(insert.params[4], "Transfer to Farrowing Pen");
  assert.equal(insert.params[7], require("../src/utils/vaccinationRules").addDays(efd, -7));
  assert.ok(calls.findIndex((c) => /COMMIT/.test(c.sql)) > calls.indexOf(insert));
});

test("confirmPregnancy — a redundant re-confirm plans nothing", async () => {
  queuePool([{ rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] }]);
  const calls = queueTransaction([{}, { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] }, {}, {}]);
  const res = makeRes();
  await confirmPregnancy({ params: { id: "b1" }, ...REQ }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /vaccination_records/.test(c.sql)), false);
});

test("updateBreeding — a corrected breeding date moves open before-farrowing plans by the same days", async () => {
  const current = { ...BREEDING_ROW, breeding_date: "2026-08-01", expected_farrowing_date: "2026-11-23" };
  queuePool([{ rows: [current] }, { rows: [{ last: null }] }, { rows: [] }, { rows: [{ assigned_to: null }] }]);
  const calls = queueTransaction([{}, { rows: [{ ...current, breeding_date: "2026-08-04", expected_farrowing_date: "2026-11-26" }] }, {}, {}]);
  const res = makeRes();
  await updateBreeding({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-08-04" } }, res);
  assert.equal(res.statusCode, 200);
  const shift = calls.find((c) => /scheduled_date = scheduled_date \+/.test(c.sql));
  assert.ok(shift, "before-farrowing plans shifted");
  assert.deepEqual(shift.params.slice(0, 2), ["b1", 3]);
});

test("confirmPregnancy — a waiting breeding has no farrower yet: nobody else is told", async () => {
  const poolCalls = queuePool([
    { rows: [BREEDING_ROW] }, // pregnancy_status: "pending"
  ]);
  queueTransaction([{}, { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] }, {}, {}]);
  const res = makeRes();

  await confirmPregnancy({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("confirmPregnancy — already confirmed sends NO duplicate notification", async () => {
  const poolCalls = queuePool([{ rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] }]);
  queueTransaction([{}, { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] }, {}, {}]);
  const res = makeRes();

  await confirmPregnancy({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  // No sow-lookup query should even fire — the notify block is skipped
  // entirely when the pregnancy was already confirmed before this call.
  assert.equal(poolCalls.length, 1);
});

test("markUnsuccessful — sets pregnancyStatus unsuccessful and sow back to Open", async () => {
  const poolCalls = queuePool([
    { rows: [BREEDING_ROW] }, // pregnancy_status: "pending"
    { rows: [{ assigned_to: null }] }, // sow lookup — no caretaker, no notify
  ]);
  const calls = queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "unsuccessful" }] },
    {},
    {},
  ]);
  const res = makeRes();

  await markUnsuccessful({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breeding.pregnancyStatus, "unsuccessful");
  assert.deepEqual(calls[2].params, ["Open", "s1", "farm-1"]);
  assert.equal(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("markUnsuccessful — a waiting breeding has no farrower yet: nobody else is told", async () => {
  const poolCalls = queuePool([
    { rows: [BREEDING_ROW] }, // pregnancy_status: "pending"
  ]);
  queueTransaction([{}, { rows: [{ ...BREEDING_ROW, pregnancy_status: "unsuccessful" }] }, {}, {}]);
  const res = makeRes();

  await markUnsuccessful({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("markUnsuccessful — a CONFIRMED pregnancy marked unsuccessful tells the caretaker picked to farrow her", async () => {
  const poolCalls = queuePool([
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed", farrowing_caretaker_id: "c1" }] },
    {},
  ]);
  queueTransaction([{}, { rows: [{ ...BREEDING_ROW, pregnancy_status: "unsuccessful" }] }, {}, {}]);
  const res = makeRes();

  await markUnsuccessful({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = poolCalls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "breedingUnsuccessfulByOwner");
});

test("markUnsuccessful — repeated calls on an already-unsuccessful breeding send NO duplicate", async () => {
  const poolCalls = queuePool([{ rows: [{ ...BREEDING_ROW, pregnancy_status: "unsuccessful" }] }]);
  queueTransaction([{}, { rows: [{ ...BREEDING_ROW, pregnancy_status: "unsuccessful" }] }, {}, {}]);
  const res = makeRes();

  await markUnsuccessful({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  // No sow-lookup query should even fire.
  assert.equal(poolCalls.length, 1);
});

test("confirmPregnancy — rolls back and returns 500 when the sow update fails", async () => {
  queuePool([{ rows: [BREEDING_ROW] }]);
  const calls = queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] },
    new Error("sow update failed"),
  ]);
  const res = makeRes();

  await confirmPregnancy({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 500);
  assert.equal(calls[calls.length - 1].sql, "ROLLBACK");
});

// ── rebreed ──────────────────────────────────────────────────────────────

// Rebreeding applies only to an unsuccessful, not-yet-farrowed breeding.
const UNSUCCESSFUL_ROW = {
  ...BREEDING_ROW,
  pregnancy_status: "unsuccessful",
  breeding_attempts: [{ date: "2026-01-01", boarId: "bo1", result: "unsuccessful" }],
};

test("rebreed — 400 when breedingDate is missing", async () => {
  queuePool([{ rows: [UNSUCCESSFUL_ROW] }]);
  const res = makeRes();
  await rebreed({ params: { id: "b1" }, ...REQ, body: {} }, res);
  assert.equal(res.statusCode, 400);
});

test("rebreed — carries forward the previous boarId unvalidated when none is supplied", async () => {
  const calls = queuePool([
    { rows: [UNSUCCESSFUL_ROW] },
    { rows: [{ ...BREEDING_ROW, breeding_date: "2026-02-01" }] },
    { rows: [{ assigned_to: null }] }, // sow lookup — no caretaker, no notify
  ]);
  const res = makeRes();
  await rebreed({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-02-01" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("rebreed — validates an explicitly-chosen new boar", async () => {
  queuePool([{ rows: [UNSUCCESSFUL_ROW] }, { rows: [] }]);
  const res = makeRes();
  await rebreed({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-02-01", boarId: "ghost" } }, res);
  assert.equal(res.statusCode, 404);
});

test("rebreed — a failed breeding has no farrower: nobody else is told", async () => {
  const calls = queuePool([
    { rows: [UNSUCCESSFUL_ROW] },
    { rows: [{ ...BREEDING_ROW, breeding_date: "2026-02-01", pregnancy_status: "pending" }] },
  ]);
  const res = makeRes();
  await rebreed({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-02-01" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("rebreed — no notification when the sow has no assigned Caretaker", async () => {
  const calls = queuePool([
    { rows: [UNSUCCESSFUL_ROW] },
    { rows: [{ ...BREEDING_ROW, breeding_date: "2026-02-01" }] },
    { rows: [{ assigned_to: null }] },
  ]);
  const res = makeRes();
  await rebreed({ params: { id: "b1" }, ...REQ, body: { breedingDate: "2026-02-01" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

// ── deleteBreeding ───────────────────────────────────────────────────────

test("deleteBreeding — 404 when not found", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);
  assert.equal(res.statusCode, 404);
});

test("deleteBreeding — 409 when PostgreSQL health_assessments still reference it", async () => {
  queuePool([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1" }] }, { rows: [{ x: 1 }] }]);
  const res = makeRes();
  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);
  assert.equal(res.statusCode, 409);
});

test("deleteBreeding — 200 and reopens the sow when it had no other active breeding", async () => {
  queuePool([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1" }] }, { rows: [] }, { rows: [] }]);
  const calls = queueTransaction([{}, { rows: [] }, {}, {}, {}, {}]);
  const res = makeRes();

  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.ok(calls.some((c) => /UPDATE sows SET status/.test(c.sql)));
});

test("deleteBreeding — does not touch the sow when another active breeding remains", async () => {
  queuePool([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1" }] }, { rows: [] }, { rows: [] }]);
  const calls = queueTransaction([{}, { rows: [{ x: 1 }] }, {}, {}, {}]);
  const res = makeRes();

  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.ok(!calls.some((c) => /UPDATE sows/.test(c.sql)));
});

test("deleteBreeding — 409 if the DELETE itself hits a foreign-key violation (race fallback)", async () => {
  queuePool([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1" }] }, { rows: [] }, { rows: [] }]);
  queueTransaction([{}, { rows: [] }, {}, foreignKeyViolation()]);
  const res = makeRes();

  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
});

test("deleteBreeding — a CONFIRMED pregnancy tells the caretaker picked to farrow her", async () => {
  const calls = queuePool([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1", sow_number: "SOW-01", pregnancy_status: "confirmed", farrowing_caretaker_id: "c1" }] },
    { rows: [] }, // no health_assessments referencing it
    { rows: [] }, // no care marked done
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  queueTransaction([{}, { rows: [] }, {}, {}, {}, {}]);
  const res = makeRes();

  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "breedingRemovedByOwner");
  assert.equal(notifyCall.params[2], "c1");
  assert.equal(notifyCall.params[4], null); // breeding_id — the row is already deleted
});

test("deleteBreeding — a PENDING (not yet confirmed) breeding sends no notification", async () => {
  const calls = queuePool([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1", sow_number: "SOW-01", pregnancy_status: "pending" }] },
    { rows: [] }, // no health_assessments referencing it
    { rows: [] }, // no care marked done
  ]);
  queueTransaction([{}, { rows: [] }, {}, {}, {}, {}]);
  const res = makeRes();

  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("deleteBreeding — an UNSUCCESSFUL breeding sends no notification", async () => {
  const calls = queuePool([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1", sow_number: "SOW-01", pregnancy_status: "unsuccessful" }] },
    { rows: [] }, // no health_assessments referencing it
    { rows: [] }, // no care marked done
  ]);
  queueTransaction([{}, { rows: [] }, {}, {}, {}, {}]);
  const res = makeRes();

  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("deleteBreeding — its open plans (e.g. the automatic pen move) are removed with it", async () => {
  queuePool([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1" }] }, { rows: [] }, { rows: [] }]);
  const calls = queueTransaction([{}, { rows: [] }, {}, {}, {}, {}]);
  const res = makeRes();

  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  const plans = calls.findIndex((c) => /DELETE FROM vaccination_records WHERE breeding_id = \$1 AND NOT completed/.test(c.sql));
  const breeding = calls.findIndex((c) => /DELETE FROM breedings/.test(c.sql));
  assert.ok(plans > 0 && plans < breeding, "open plans removed before the breeding");
});

test("deleteBreeding — 409 with a plain message when care on it is marked done", async () => {
  queuePool([{ rows: [{ farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1" }] }, { rows: [] }, { rows: [{ x: 1 }] }]);
  const calls = queueTransaction([]);
  const res = makeRes();

  await deleteBreeding({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /care marked as done/);
  assert.equal(calls.length, 0);
});

// ── farrowBreeding ───────────────────────────────────────────────────────

test("farrowBreeding — 404 when not found", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await farrowBreeding({ params: { id: "b1" }, ...REQ, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("farrowBreeding — 409 when already completed", async () => {
  queuePool([{ rows: [{ ...BREEDING_ROW, completed: true }] }]);
  const res = makeRes();
  await farrowBreeding({ params: { id: "b1" }, ...REQ, body: {} }, res);
  assert.equal(res.statusCode, 409);
});

test("farrowBreeding — 400 when litter totals don't add up", async () => {
  queuePool([{ rows: [BREEDING_ROW] }]);
  const res = makeRes();
  await farrowBreeding(
    {
      params: { id: "b1" },
      ...REQ,
      body: { farrowingDate: "2026-04-25", totalBorn: 10, bornAlive: 5, stillborn: 2, mummified: 1 },
    },
    res
  );
  assert.equal(res.statusCode, 400);
});

test("farrowBreeding — 200, syncs previousGestationDays, and reopens the sow", async () => {
  const calls = queuePool([
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] },
    // (farrowBreeding's own caretaker-notification lookup, AFTER the
    // transaction commits) — this sow has no assigned caretaker, so no
    // notification should be sent.
    { rows: [{ assigned_to: null }] },
  ]);
  queueTransaction([
    {}, // BEGIN
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-25", total_born: 10, born_alive: 9, stillborn: 1, mummified: 0, farrowed_by_role: "Owner", farrowed_by_user_id: "owner-1", farrowed_by_name: "Kurt" }] }, // UPDATE breedings
    { rows: [{ manual_previous_gestation_days: null }] }, // sync: SELECT sows
    { rows: [] }, // sync: SELECT breedings
    {}, // sync: UPDATE sows
    { rows: [] }, // otherActive check
    {}, // setSowStatus
    {}, // COMMIT
  ]);
  const res = makeRes();

  await farrowBreeding(
    {
      params: { id: "b1" },
      ...REQ,
      body: { farrowingDate: "2026-04-25", totalBorn: 10, bornAlive: 9, stillborn: 1, mummified: 0 },
      userProfile: { displayName: "Kurt" },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breeding.completed, true);
  assert.deepEqual(res.body.breeding.farrowedBy, { role: "Owner", userId: "owner-1", name: "Kurt" });
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("farrowBreeding — dates the cycle's after-farrowing vaccination records from the actual farrowing day", async () => {
  queuePool([{ rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] }, { rows: [{ assigned_to: null }] }]);
  const tx = queueTransaction([
    {}, // BEGIN
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-22" }] }, // UPDATE breedings
    { rows: [{ manual_previous_gestation_days: null }] },
    { rows: [] },
    {},
    { rows: [] }, // otherActive check
    {}, // setSowStatus
  ]);
  const res = makeRes();
  await farrowBreeding(
    {
      params: { id: "b1" },
      ...REQ,
      body: { farrowingDate: "2026-04-22", totalBorn: 10, bornAlive: 9, stillborn: 1, mummified: 0 },
      userProfile: { displayName: "Kurt" },
    },
    res
  );
  assert.equal(res.statusCode, 200);
  const vax = tx.filter((c) => /UPDATE vaccination_records SET scheduled_date/.test(c.sql));
  assert.equal(vax.length, 2); // sow After Farrowing + piglet records
  assert.deepEqual(vax[0].params.slice(0, 2), ["b1", "2026-04-22"]);
  // Inside the transaction, before COMMIT.
  assert.ok(tx.findIndex((c) => /COMMIT/.test(c.sql)) > tx.indexOf(vax[1]));
});

test("farrowBreeding — the ticked farrowing-day plan is marked done on the farrowing date", async () => {
  queuePool([{ rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] }, { rows: [{ assigned_to: null }] }]);
  const tx = queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-25" }] },
    { rows: [{ manual_previous_gestation_days: null }] },
    { rows: [] },
    {},
    { rows: [] },
    {},
  ]);
  const res = makeRes();
  await farrowBreeding(
    {
      params: { id: "b1" },
      ...REQ,
      body: {
        farrowingDate: "2026-04-25",
        totalBorn: 10,
        bornAlive: 9,
        stillborn: 1,
        mummified: 0,
        completeVaccinationIds: ["v-ab"],
      },
      userProfile: { displayName: "Kurt" },
    },
    res
  );
  assert.equal(res.statusCode, 200);
  const done = tx.find((c) => /UPDATE vaccination_records\s+SET completed = true/.test(c.sql));
  assert.ok(done, "farrowing-day plan completed in the same transaction");
  assert.deepEqual(done.params, [["v-ab"], "b1", "2026-04-25", "Kurt • Owner", REQ.user.uid]);
  assert.ok(tx.findIndex((c) => /COMMIT/.test(c.sql)) > tx.indexOf(done));
});

test("farrowBreeding — suggested care ticked as given is recorded done on the farrowing date", async () => {
  queuePool([{ rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] }, { rows: [{ assigned_to: null }] }]);
  const tx = queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-25" }] },
    { rows: [{ manual_previous_gestation_days: null }] },
    { rows: [] },
    {},
    { rows: [] },
    {},
  ]);
  const res = makeRes();
  await farrowBreeding(
    {
      params: { id: "b1" },
      ...REQ,
      body: {
        farrowingDate: "2026-04-25",
        totalBorn: 10,
        bornAlive: 9,
        stillborn: 1,
        mummified: 0,
        recordGivenNames: ["Antibiotic Injection"],
      },
      userProfile: { displayName: "Kurt" },
    },
    res
  );
  assert.equal(res.statusCode, 200);
  const given = tx.find((c) => /INSERT INTO vaccination_records/.test(c.sql) && /NOT EXISTS/.test(c.sql));
  assert.ok(given, "recorded in the same transaction");
  assert.deepEqual(given.params, ["b1", "Antibiotic Injection", "medication", "2026-04-25", "Kurt • Owner", REQ.user.uid]);
  assert.ok(tx.findIndex((c) => /COMMIT/.test(c.sql)) > tx.indexOf(given));
});

test("farrowBreeding — tells the caretaker picked to farrow her", async () => {
  const calls = queuePool([
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed", farrowing_caretaker_id: "c1" }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  queueTransaction([
    {}, // BEGIN
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-25", total_born: 10, born_alive: 9, stillborn: 1, mummified: 0, farrowed_by_role: "Owner", farrowed_by_user_id: "owner-1", farrowed_by_name: "Kurt" }] }, // UPDATE breedings
    { rows: [{ manual_previous_gestation_days: null }] }, // sync: SELECT sows
    { rows: [] }, // sync: SELECT breedings
    {}, // sync: UPDATE sows
    { rows: [] }, // otherActive check
    {}, // setSowStatus
    {}, // COMMIT
  ]);
  const res = makeRes();

  await farrowBreeding(
    {
      params: { id: "b1" },
      ...REQ,
      body: { farrowingDate: "2026-04-25", totalBorn: 10, bornAlive: 9, stillborn: 1, mummified: 0 },
      userProfile: { displayName: "Kurt" },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "farrowingRecordedByOwner"); // type
  assert.equal(notifyCall.params[2], "c1"); // caretaker_id
});

test("farrowMyBreeding — 404 when the sow is theirs but the farrowing wasn't handed over", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...BREEDING_ROW, farrowing_caretaker_id: null }] },
    { rows: [{ assigned_to: "c1" }] },
  ]);
  const res = makeRes();
  await farrowMyBreeding(
    {
      params: { id: "b1" },
      user: { uid: "caretaker-uid" },
      userProfile: { displayName: "Ana" },
      body: { farrowingDate: "2026-04-25", totalBorn: 8, bornAlive: 8, stillborn: 0, mummified: 0 },
    },
    res
  );
  assert.equal(res.statusCode, 404);
});

// ── setFarrowingHandler (the Owner's hand-over on the gestation card) ────

test("setFarrowingHandler — hands it to any active caretaker of the farm and tells them", async () => {
  const calls = queuePool([
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed", farrowing_caretaker_id: null }] },
    { rows: [{ id: "c1" }] },
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed", farrowing_caretaker_id: "c1" }] },
    {}, // farrowingHandedOver
  ]);
  const res = makeRes();
  await setFarrowingHandler({ params: { id: "b1" }, ...REQ, body: { caretakerId: "c1" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breeding.farrowingCaretakerId, "c1");
  const note = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(note.params[0], "farrowingHandedOver");
  assert.equal(note.params[2], "c1");
});

test("setFarrowingHandler — only to an active caretaker of this farm", async () => {
  queuePool([
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed" }] },
    { rows: [] }, // not an active caretaker of this farm
  ]);
  const res = makeRes();
  await setFarrowingHandler({ params: { id: "b1" }, ...REQ, body: { caretakerId: "c9" } }, res);
  assert.equal(res.statusCode, 400);
});

test("setFarrowingHandler — taking it back tells the caretaker", async () => {
  const calls = queuePool([
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed", farrowing_caretaker_id: "c1" }] },
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed", farrowing_caretaker_id: null }] },
    {}, // farrowingTakenBack
  ]);
  const res = makeRes();
  await setFarrowingHandler({ params: { id: "b1" }, ...REQ, body: { caretakerId: null } }, res);
  assert.equal(res.statusCode, 200);
  const note = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(note.params[0], "farrowingTakenBack");
  assert.equal(note.params[2], "c1");
});

test("setFarrowingHandler — 409 once she has farrowed", async () => {
  queuePool([{ rows: [{ ...BREEDING_ROW, completed: true }] }]);
  const res = makeRes();
  await setFarrowingHandler({ params: { id: "b1" }, ...REQ, body: { caretakerId: null } }, res);
  assert.equal(res.statusCode, 409);
});

// ── deleteFarrowingRecord ────────────────────────────────────────────────

// Bred 100 days ago: she could still be pregnant (up to Day 125).
const RECENT_BRED = new Date(Date.now() - 100 * 86400000).toISOString().slice(0, 10);

test("deleteFarrowingRecord — back to In Gestation is refused past Day 125 (no sow is pregnant that long)", async () => {
  queuePool([
    { rows: [{ ...BREEDING_ROW, breeding_date: "2025-01-01", completed: true, pregnancy_status: "confirmed" }] },
    { rows: [] },
  ]);
  const res = makeRes();
  await deleteFarrowingRecord({ params: { id: "b1" }, ...REQ }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, "TOO_LATE_TO_BE_PREGNANT");
});

test("deleteFarrowingRecord — 409 when there is no farrowing record", async () => {
  queuePool([{ rows: [BREEDING_ROW] }]);
  const res = makeRes();
  await deleteFarrowingRecord({ params: { id: "b1" }, ...REQ }, res);
  assert.equal(res.statusCode, 409);
});

test("deleteFarrowingRecord — clears the record, resyncs, and reopens gestation if previously confirmed", async () => {
  const poolCalls = queuePool([
    { rows: [{ ...BREEDING_ROW, breeding_date: RECENT_BRED, completed: true, pregnancy_status: "confirmed" }] },
    { rows: [] }, // no later breeding
    { rows: [{ assigned_to: null }] }, // sow lookup, AFTER the transaction — no caretaker, no notify
  ]);
  const calls = queueTransaction([
    {}, // BEGIN
    { rows: [{ ...BREEDING_ROW, completed: false }] }, // UPDATE breedings
    { rows: [{ manual_previous_gestation_days: 114 }] }, // sync: SELECT sows
    { rows: [] }, // sync: SELECT breedings
    {}, // sync: UPDATE sows
    {}, // setSowStatus (In Gestation)
    {}, // COMMIT
  ]);
  const res = makeRes();

  await deleteFarrowingRecord({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.ok(calls.some((c) => c.params && c.params[0] === "In Gestation"));
  assert.equal(poolCalls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("deleteFarrowingRecord — tells the caretaker picked to farrow her when gestation actually reopens", async () => {
  const poolCalls = queuePool([
    { rows: [{ ...BREEDING_ROW, breeding_date: RECENT_BRED, completed: true, pregnancy_status: "confirmed", farrowing_caretaker_id: "c1" }] },
    { rows: [] }, // no later breeding
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, completed: false }] },
    { rows: [{ manual_previous_gestation_days: 114 }] },
    { rows: [] },
    {},
    {},
    {},
  ]);
  const res = makeRes();

  await deleteFarrowingRecord({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = poolCalls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "gestationReopenedByOwner");
  assert.equal(notifyCall.params[2], "c1");
});

test("deleteFarrowingRecord — pregnancy_status NOT confirmed means gestation does not reopen, so no notification", async () => {
  const poolCalls = queuePool([
    { rows: [{ ...BREEDING_ROW, breeding_date: RECENT_BRED, completed: true, pregnancy_status: "pending" }] },
    { rows: [] }, // no later breeding
  ]);
  queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, completed: false }] },
    { rows: [{ manual_previous_gestation_days: 114 }] },
    { rows: [] },
    {},
    {},
  ]);
  const res = makeRes();

  await deleteFarrowingRecord({ params: { id: "b1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  // Only the record + later-breeding lookups — no post-transaction sow lookup.
  assert.equal(poolCalls.length, 2);
});

test("deleteFarrowingRecord — 409 when she was bred again after it (only her latest farrowing can be removed)", async () => {
  queuePool([
    { rows: [{ ...BREEDING_ROW, completed: true, pregnancy_status: "confirmed" }] },
    { rows: [{ "?column?": 1 }] }, // a later breeding
  ]);
  const res = makeRes();
  await deleteFarrowingRecord({ params: { id: "b1" }, ...REQ }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, "LATER_BREEDING_EXISTS");
});

// ── farrowMyBreeding (Caretaker) ─────────────────────────────────────────

test("farrowMyBreeding — 404 when no active caretaker relationship", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await farrowMyBreeding({ params: { id: "b1" }, user: { uid: "caretaker-uid" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("farrowMyBreeding — 404 when the sow isn't assigned to the caller", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [BREEDING_ROW] },
    { rows: [{ assigned_to: "someone-else" }] },
  ]);
  const res = makeRes();
  await farrowMyBreeding({ params: { id: "b1" }, user: { uid: "caretaker-uid" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("farrowMyBreeding — 404 when unassigned, even with can_record_farrowing true (permission never substitutes for assignment)", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active", can_record_farrowing: true }] },
    { rows: [BREEDING_ROW] },
    { rows: [{ assigned_to: "someone-else" }] },
  ]);
  const res = makeRes();
  await farrowMyBreeding({ params: { id: "b1" }, user: { uid: "caretaker-uid" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("farrowMyBreeding — 404 for a breeding in a different farm (no information leak)", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active", can_record_farrowing: true }] },
    { rows: [{ ...BREEDING_ROW, farm_id: "farm-2" }] },
  ]);
  const res = makeRes();
  await farrowMyBreeding({ params: { id: "b1" }, user: { uid: "caretaker-uid" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("farrowMyBreeding — 404 when the sow is assigned to a DIFFERENT caretaker", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [BREEDING_ROW] },
    { rows: [{ assigned_to: "c2" }] },
  ]);
  const res = makeRes();
  await farrowMyBreeding({ params: { id: "b1" }, user: { uid: "caretaker-uid" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("farrowMyBreeding — 404 when the sow is unassigned", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [BREEDING_ROW] },
    { rows: [{ assigned_to: null }] },
  ]);
  const res = makeRes();
  await farrowMyBreeding({ params: { id: "b1" }, user: { uid: "caretaker-uid" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("farrowMyBreeding — 200 and notifies the Owner (the caretaker picked to farrow her)", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...BREEDING_ROW, pregnancy_status: "confirmed", farrowing_caretaker_id: "c1" }] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    {}, // notifyOwner's INSERT INTO notifications
  ]);
  queueTransaction([
    {},
    { rows: [{ ...BREEDING_ROW, completed: true, farrowing_date: "2026-04-25", total_born: 8, born_alive: 8, stillborn: 0, mummified: 0, farrowed_by_role: "Caretaker", farrowed_by_user_id: "caretaker-uid", farrowed_by_name: "Ana" }] },
    { rows: [{ manual_previous_gestation_days: null }] },
    { rows: [] },
    {},
    { rows: [] },
    {},
    {},
  ]);
  const res = makeRes();

  await farrowMyBreeding(
    {
      params: { id: "b1" },
      user: { uid: "caretaker-uid" },
      userProfile: { displayName: "Ana" },
      body: { farrowingDate: "2026-04-25", totalBorn: 8, bornAlive: 8, stillborn: 0, mummified: 0 },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "farrowingRecorded"); // type
  assert.equal(notifyCall.params[2], "owner-1"); // owner_id
  // One farrowing event → exactly one Owner notification (no duplicate
  // "task completed" alongside it — recording a farrowing never touches tasks).
  assert.equal(calls.filter((c) => /INSERT INTO notifications/.test(c.sql)).length, 1);
  assert.equal(calls.some((c) => /\btasks\b/.test(c.sql)), false);
});

// ── Her litter ends: weaned / died / fostered ────────────────────────────
const FARROWED_ROW = { ...BREEDING_ROW, completed: true, farrowing_date: "2026-10-01", pregnancy_status: "confirmed" };

test("recordWeaning — weaned: saves the day and why, and marks her Weaning plan done", async () => {
  queuePool([{ rows: [FARROWED_ROW] }, { rows: [] }]);
  const tx = queueTransaction([{}, { rows: [{ ...FARROWED_ROW, weaned_on: "2026-10-10", litter_end_reason: "weaned" }] }, {}, {}]);
  const res = makeRes();
  await recordWeaning({ ...REQ, params: { id: "b1" }, body: { weanedOn: "2026-10-10" }, userProfile: { displayName: "Kurt" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.breeding.litterEndReason, "weaned");
  assert.deepEqual(tx.find((c) => /UPDATE breedings SET weaned_on/.test(c.sql)).params, ["2026-10-10", "b1", "weaned"]);
  assert.ok(tx.some((c) => /UPDATE vaccination_records/.test(c.sql)), "Weaning plan done");
});

test("recordWeaning — all piglets died: saved as 'died', and the Weaning plan goes (there was no weaning)", async () => {
  queuePool([{ rows: [FARROWED_ROW] }, { rows: [] }]);
  const tx = queueTransaction([{}, { rows: [{ ...FARROWED_ROW, weaned_on: "2026-10-03", litter_end_reason: "died" }] }, {}, {}]);
  const res = makeRes();
  await recordWeaning(
    { ...REQ, params: { id: "b1" }, body: { weanedOn: "2026-10-03", reason: "died" }, userProfile: { displayName: "Kurt" } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.equal(tx.find((c) => /UPDATE breedings SET weaned_on/.test(c.sql)).params[2], "died");
  assert.ok(tx.some((c) => /DELETE FROM vaccination_records/.test(c.sql)), "Weaning plan removed");
  assert.equal(tx.some((c) => /SET completed = true/.test(c.sql)), false, "no weaning done");
  // Her piglets' plans left: not needed (kept).
  const nn = tx.find((c) => /SET not_needed_reason = \$2/.test(c.sql));
  assert.deepEqual(nn.params, ["b1", "piglets-died", "piglet"]);
});

test("recordWeaning — piglets still on the farm keep their plans; sold / gone: not needed", async () => {
  const run = async (body) => {
    queuePool([{ rows: [FARROWED_ROW] }, { rows: [] }]);
    const tx = queueTransaction([{}, { rows: [{ ...FARROWED_ROW, weaned_on: "2026-10-03" }] }, {}, {}]);
    const res = makeRes();
    await recordWeaning(
      { ...REQ, params: { id: "b1" }, body: { weanedOn: "2026-10-03", ...body }, userProfile: { displayName: "Kurt" } },
      res
    );
    assert.equal(res.statusCode, 200);
    return tx.find((c) => /SET not_needed_reason = \$2/.test(c.sql))?.params[1] ?? null;
  };
  assert.equal(await run({ reason: "gone", why: "bottle" }), null);
  assert.equal(await run({ reason: "gone", why: "to-sow" }), null);
  assert.equal(await run({ reason: "gone", why: "sold" }), "piglets-sold");
  assert.equal(await run({ reason: "gone", why: "other", note: "Given away" }), "piglets-gone");
});

test("recordWeaning — gone early → Other: saved as 'gone' with the typed note, and the Weaning plan goes", async () => {
  queuePool([{ rows: [FARROWED_ROW] }, { rows: [] }]);
  const tx = queueTransaction([{}, { rows: [{ ...FARROWED_ROW, weaned_on: "2026-10-03", litter_end_reason: "gone" }] }, {}, {}]);
  const res = makeRes();
  await recordWeaning(
    {
      ...REQ,
      params: { id: "b1" },
      body: { weanedOn: "2026-10-03", reason: "gone", why: "other", note: "  Sold for lechon  " },
      userProfile: { displayName: "Kurt" },
    },
    res
  );
  assert.equal(res.statusCode, 200);
  const params = tx.find((c) => /UPDATE breedings SET weaned_on/.test(c.sql)).params;
  assert.equal(params[2], "gone");
  assert.equal(params[7], "other");
  assert.equal(params[8], "Sold for lechon");
  assert.ok(tx.some((c) => /DELETE FROM vaccination_records/.test(c.sql)), "Weaning plan removed");
});

test("recordWeaning — all died: why is one of its own reasons; the note is kept only for other", async () => {
  const refused = makeRes();
  queuePool([{ rows: [FARROWED_ROW] }]);
  await recordWeaning({ ...REQ, params: { id: "b1" }, body: { weanedOn: "2026-10-03", reason: "died", why: "no-milk" } }, refused);
  assert.equal(refused.statusCode, 400);

  queuePool([{ rows: [FARROWED_ROW] }, { rows: [] }]);
  const tx = queueTransaction([{}, { rows: [{ ...FARROWED_ROW, weaned_on: "2026-10-03", litter_end_reason: "died" }] }, {}, {}]);
  const res = makeRes();
  await recordWeaning(
    {
      ...REQ,
      params: { id: "b1" },
      body: { weanedOn: "2026-10-03", reason: "died", why: "weak", note: "ignored" },
      userProfile: { displayName: "Kurt" },
    },
    res
  );
  assert.equal(res.statusCode, 200);
  const params = tx.find((c) => /UPDATE breedings SET weaned_on/.test(c.sql)).params;
  assert.equal(params[7], "weak");
  assert.equal(params[8], null);
});

test("recordWeaning — an unknown reason is refused", async () => {
  const res = makeRes();
  await recordWeaning({ ...REQ, params: { id: "b1" }, body: { weanedOn: "2026-10-03", reason: "sold" } }, res);
  assert.equal(res.statusCode, 400);
});
