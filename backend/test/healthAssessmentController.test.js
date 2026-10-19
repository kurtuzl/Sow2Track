// healthAssessmentController (PostgreSQL) behavior tests. Same stubbing
// approach as breedingController.test.js: pool.query is a response queue
// consumed in call order. No real database connection is made — this
// controller no longer touches Firestore at all (notifyOwner now writes to
// PostgreSQL too — see this migration's report).

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  listAssessments,
  getMyHealthAssessments,
  createAssessment,
  createMyAssessment,
  updateAssessment,
  updateMyAssessment,
  deleteAssessment,
  filterMyAssessments,
  isAssessableByCaretaker,
  buildOwnerNotification,
  buildCaretakerNotification,
  isMeaningfulAssessmentChange,
} = require("../src/controllers/healthAssessmentController");
const { stageLoader } = require("../src/utils/assessmentStage");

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
  // Saves/edits now run in a transaction (assessment + history entry, and a
  // task completion when there is one). The transaction client shares this
  // same ordered queue; BEGIN/COMMIT/ROLLBACK and the append-only history
  // INSERT are recorded but consume nothing, so these tests' queues stay
  // about the assessment/notification statements they were written for.
  pool.connect = async () => ({
    query: async (sql, params) => {
      if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql) || /INSERT INTO health_assessment_activities/.test(sql)) {
        calls.push({ sql, params });
        return {};
      }
      return (await pool.query(sql, params)) ?? {};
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

const BREEDING_ROW = {
  id: "b1",
  sow_id: "s1",
  sow_number: "SOW-01",
  breeding_date: "2026-01-01",
  completed: false,
  pregnancy_status: "confirmed",
  farm_id: "farm-1",
  owner_id: "owner-1",
};

const VALID_FORM = {
  appetite: "normal",
  activityLevel: "normal",
  movement: "normal",
  physicalCondition: "no-concern",
  behavior: "normal",
  otherSigns: "none",
};

const ASSESSMENT_ROW = {
  id: "a1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  breeding_id: "b1",
  sow_id: "s1",
  submitted_by: "owner-1",
  sow_number: "SOW-01",
  submitted_by_name: "Kurt",
  assessment_date: "2026-03-01",
  gestation_day: 59,
  appetite: "normal",
  activity_level: "normal",
  movement: "normal",
  physical_condition: "no-concern",
  behavior: "normal",
  other_signs: "none",
  notes: "",
  action_taken: "",
  action_taken_by: "",
  photos: [],
  risk_level: "low",
  risk_indicators: [],
  recommendation: "Sow appears to be in good condition. Continue regular care and ensure clean water is always available.",
  created_at: new Date("2026-03-01T00:00:00.000Z"),
};

// Today in Philippine time — a caretaker edits only their own check, today.
const MANILA_TODAY = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
// A caretaker's own check, made today — theirs to edit.
const MY_TODAY_ROW = { ...ASSESSMENT_ROW, submitted_by: "caretaker-uid", assessment_date: MANILA_TODAY };

// ── Pure helpers ─────────────────────────────────────────────────────────

test("filterMyAssessments — keeps only assessments whose sowId is in mySowIds", () => {
  assert.deepEqual(
    filterMyAssessments([{ id: "a1", sowId: "s1" }, { id: "a2", sowId: "s2" }], new Set(["s1"])),
    [{ id: "a1", sowId: "s1" }]
  );
});

test("isAssessableByCaretaker — any sow of the caretaker's farm (assigned to anyone or no one)", () => {
  const caretaker = { id: "c1", farm_id: "farm-1" };
  const sow = { farm_id: "farm-1", archived: false };
  assert.equal(isAssessableByCaretaker({ farm_id: "farm-1" }, sow, caretaker), true);
  assert.equal(isAssessableByCaretaker({ farm_id: "farm-1" }, { ...sow, assigned_to: "someone-else" }, caretaker), true);
  assert.equal(isAssessableByCaretaker({ farm_id: "farm-2" }, sow, caretaker), false);
  assert.equal(isAssessableByCaretaker({ farm_id: "farm-1" }, { farm_id: "farm-2", archived: false }, caretaker), false);
  assert.equal(isAssessableByCaretaker({ farm_id: "farm-1" }, { ...sow, archived: true }, caretaker), false);
  assert.equal(isAssessableByCaretaker(null, sow, caretaker), false);
  assert.equal(isAssessableByCaretaker({ farm_id: "farm-1" }, null, caretaker), false);
  assert.equal(isAssessableByCaretaker({ farm_id: "farm-1" }, sow, null), false);
});

test("buildOwnerNotification — healthAssessmentCreated payload shape; null for other types", () => {
  assert.deepEqual(
    buildOwnerNotification("healthAssessmentCreated", {
      sowId: "s1",
      breedingId: "b1",
      healthAssessmentId: "a1",
      caretakerName: "Ana",
      sowNumber: "SOW-01",
      riskLevel: "medium",
    }),
    {
      type: "healthAssessmentCreated",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: "a1",
      data: { caretakerName: "Ana", sowNumber: "SOW-01", riskLevel: "medium" },
    }
  );
  assert.equal(buildOwnerNotification("taskAssigned", {}), null);
});

test("buildOwnerNotification — healthAssessmentUpdated shares healthAssessmentCreated's payload shape", () => {
  assert.deepEqual(
    buildOwnerNotification("healthAssessmentUpdated", {
      sowId: "s1",
      breedingId: "b1",
      healthAssessmentId: "a1",
      caretakerName: "Ana",
      sowNumber: "SOW-01",
      riskLevel: "high",
    }),
    {
      type: "healthAssessmentUpdated",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: "a1",
      data: { caretakerName: "Ana", sowNumber: "SOW-01", riskLevel: "high" },
    }
  );
});

test("buildCaretakerNotification — healthAssessmentCreatedByOwner payload shape; null for other types", () => {
  assert.deepEqual(
    buildCaretakerNotification("healthAssessmentCreatedByOwner", {
      sowId: "s1",
      breedingId: "b1",
      healthAssessmentId: "a1",
      sowNumber: "SOW-01",
      riskLevel: "medium",
    }),
    {
      type: "healthAssessmentCreatedByOwner",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: "a1",
      data: { sowNumber: "SOW-01", riskLevel: "medium" },
    }
  );
  assert.equal(buildCaretakerNotification("healthAssessmentCreated", {}), null);
});

test("buildCaretakerNotification — healthAssessmentUpdatedByOwner shares the created payload shape", () => {
  assert.deepEqual(
    buildCaretakerNotification("healthAssessmentUpdatedByOwner", {
      sowId: "s1",
      breedingId: "b1",
      healthAssessmentId: "a1",
      sowNumber: "SOW-01",
      riskLevel: "high",
    }),
    {
      type: "healthAssessmentUpdatedByOwner",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: "a1",
      data: { sowNumber: "SOW-01", riskLevel: "high" },
    }
  );
});

test("buildCaretakerNotification — healthAssessmentDeletedByOwner always omits healthAssessmentId (row already deleted)", () => {
  assert.deepEqual(
    buildCaretakerNotification("healthAssessmentDeletedByOwner", {
      sowId: "s1",
      breedingId: "b1",
      healthAssessmentId: "a1",
      sowNumber: "SOW-01",
    }),
    {
      type: "healthAssessmentDeletedByOwner",
      sowId: "s1",
      breedingId: "b1",
      taskId: null,
      healthAssessmentId: null,
      data: { sowNumber: "SOW-01" },
    }
  );
});

test("isMeaningfulAssessmentChange — a changed checklist field is meaningful", () => {
  assert.equal(isMeaningfulAssessmentChange({ appetite: "no-appetite" }, ASSESSMENT_ROW), true);
});

test("isMeaningfulAssessmentChange — the same value re-sent is not meaningful", () => {
  assert.equal(isMeaningfulAssessmentChange({ appetite: "normal" }, ASSESSMENT_ROW), false);
});

test("isMeaningfulAssessmentChange — a changed actionTaken is meaningful", () => {
  assert.equal(isMeaningfulAssessmentChange({ actionTaken: "Gave electrolytes" }, ASSESSMENT_ROW), true);
});

test("isMeaningfulAssessmentChange — the same actionTaken re-sent is not meaningful", () => {
  assert.equal(isMeaningfulAssessmentChange({ actionTaken: "" }, ASSESSMENT_ROW), false);
});

test("isMeaningfulAssessmentChange — notes/photos-only changes are not meaningful", () => {
  assert.equal(isMeaningfulAssessmentChange({ notes: "watching closely" }, ASSESSMENT_ROW), false);
  assert.equal(
    isMeaningfulAssessmentChange({ photos: ["data:image/png;base64,aaa"] }, ASSESSMENT_ROW),
    false
  );
});

test("isMeaningfulAssessmentChange — an empty body is not meaningful", () => {
  assert.equal(isMeaningfulAssessmentChange({}, ASSESSMENT_ROW), false);
});

// ── listAssessments / getMyHealthAssessments ────────────────────────────

test("listAssessments — scoped to farmId, serialized to the API shape", async () => {
  queuePool([{ rows: [ASSESSMENT_ROW] }]);
  const res = makeRes();

  await listAssessments({ farmId: "farm-1" }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.assessments[0].sowId, "s1");
  assert.equal(res.body.assessments[0].assessmentDate, "2026-03-01");
  assert.deepEqual(res.body.assessments[0].photos, []);
});

test("listAssessments — 500 on database failure", async () => {
  queuePool([new Error("connection lost")]);
  const res = makeRes();
  await listAssessments({ farmId: "farm-1" }, res);
  assert.equal(res.statusCode, 500);
});

test("getMyHealthAssessments — 404 when no active caretaker relationship", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await getMyHealthAssessments({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 404);
});

test("getMyHealthAssessments — 200 with assessments for the caller's assigned sows", async () => {
  queuePool([{ rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] }, { rows: [ASSESSMENT_ROW] }]);
  const res = makeRes();
  await getMyHealthAssessments({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.assessments.length, 1);
});

// ── createAssessment (Owner) ─────────────────────────────────────────────

for (const [label, actionTaken] of [["missing", undefined], ["null", null], ["empty", ""], ["whitespace-only", "   "]]) {
  test(`createAssessment (Owner) — ${label} Action Taken is fine: 201, saved as not recorded yet`, async () => {
    const calls = queuePool([{ rows: [BREEDING_ROW] }, { rows: [{ ...ASSESSMENT_ROW, action_taken: "" }] }, { rows: [{ assigned_to: null }] }]);
    const res = makeRes();
    await createAssessment({ ...REQ, body: { breedingId: "b1", ...VALID_FORM, actionTaken } }, res);
    assert.equal(res.statusCode, 201);
    const insert = calls.find((c) => /INSERT INTO health_assessments/.test(c.sql));
    assert.equal(insert.params[16], "");
  });
}

test("createAssessment — 400 when breedingId is missing", async () => {
  const res = makeRes();
  await createAssessment({ ...REQ, body: {} }, res);
  assert.equal(res.statusCode, 400);
});

test("createAssessment — 404 when the breeding is not found / wrong farm", async () => {
  queuePool([{ rows: [{ ...BREEDING_ROW, farm_id: "farm-2" }] }]);
  const res = makeRes();
  await createAssessment({ ...REQ, body: { breedingId: "b1", ...VALID_FORM } }, res);
  assert.equal(res.statusCode, 404);
});

test("createAssessment — 409 when the gestation is completed and she is past weaning", async () => {
  // Farrowed long ago: not After Farrowing any more.
  stageLoader.loadSowBreedings = async () => [
    { id: "b1", completed: true, pregnancy_status: "confirmed", farrowing_date: "2020-01-01" },
  ];
  queuePool([{ rows: [{ ...BREEDING_ROW, completed: true }] }]);
  const res = makeRes();
  await createAssessment({ ...REQ, body: { breedingId: "b1", ...VALID_FORM } }, res);
  assert.equal(res.statusCode, 409);
});

test("createAssessment — 409 when pregnancy is not confirmed", async () => {
  queuePool([{ rows: [{ ...BREEDING_ROW, pregnancy_status: "pending" }] }]);
  const res = makeRes();
  await createAssessment({ ...REQ, body: { breedingId: "b1", ...VALID_FORM } }, res);
  assert.equal(res.statusCode, 409);
});

test("createAssessment — 400 on an invalid checklist answer", async () => {
  queuePool([{ rows: [BREEDING_ROW] }]);
  const res = makeRes();
  await createAssessment(
    { ...REQ, body: { breedingId: "b1", ...VALID_FORM, appetite: "not-a-real-value" } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /appetite/);
});

test("createAssessment — 400 when photos is not an array of data URLs", async () => {
  queuePool([{ rows: [BREEDING_ROW] }]);
  const res = makeRes();
  await createAssessment(
    { ...REQ, body: { breedingId: "b1", ...VALID_FORM, photos: ["not-a-data-url"] } },
    res
  );
  assert.equal(res.statusCode, 400);
});

test("createAssessment — 400 when more than 5 photos are supplied", async () => {
  queuePool([{ rows: [BREEDING_ROW] }]);
  const res = makeRes();
  const photos = Array(6).fill("data:image/png;base64,aaa");
  await createAssessment({ ...REQ, body: { breedingId: "b1", ...VALID_FORM, photos } }, res);
  assert.equal(res.statusCode, 400);
});

test("createAssessment — 201 computes risk/recommendation and derives gestationDay from the breeding", async () => {
  const calls = queuePool([
    { rows: [BREEDING_ROW] },
    { rows: [ASSESSMENT_ROW] },
    // (createAssessment's own caretaker-notification lookup) — this sow has
    // no assigned caretaker, so no notification should be sent.
    { rows: [{ assigned_to: null }] },
  ]);
  const res = makeRes();

  await createAssessment(
    {
      ...REQ,
      body: { breedingId: "b1", ...VALID_FORM, photos: ["data:image/png;base64,aaa"] },
      userProfile: { displayName: "Kurt" },
    },
    res
  );

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.assessment.riskLevel, "low");
  assert.equal(res.body.assessment.breedingId, "b1");
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("createAssessment — no sow's caretaker any more: nobody else is told", async () => {
  const calls = queuePool([
    { rows: [BREEDING_ROW] },
    { rows: [ASSESSMENT_ROW] },
  ]);
  const res = makeRes();

  await createAssessment(
    {
      ...REQ,
      body: { breedingId: "b1", ...VALID_FORM },
      userProfile: { displayName: "Kurt" },
    },
    res
  );

  assert.equal(res.statusCode, 201);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("createAssessment — a high-risk form produces riskLevel high with indicators", async () => {
  queuePool([
    { rows: [BREEDING_ROW] },
    {
      rows: [
        {
          ...ASSESSMENT_ROW,
          appetite: "no-appetite",
          movement: "difficulty-walking",
          risk_level: "high",
          risk_indicators: ["No appetite", "Difficulty walking"],
        },
      ],
    },
    { rows: [{ assigned_to: null }] }, // sow lookup — no caretaker to notify
  ]);
  const res = makeRes();

  await createAssessment(
    {
      ...REQ,
      body: { breedingId: "b1", ...VALID_FORM, appetite: "no-appetite", movement: "difficulty-walking" },
    },
    res
  );

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.assessment.riskLevel, "high");
  assert.deepEqual(res.body.assessment.riskIndicators, ["No appetite", "Difficulty walking"]);
});

// ── createMyAssessment (Caretaker) ───────────────────────────────────────

test("createMyAssessment — 404 for another farm's sow", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [BREEDING_ROW] },
    { rows: [{ farm_id: "farm-2", archived: false }] },
  ]);
  const res = makeRes();
  await createMyAssessment({ user: { uid: "caretaker-uid" }, body: { breedingId: "b1", ...VALID_FORM } }, res);
  assert.equal(res.statusCode, 404);
});

test("createMyAssessment — 201 inherits ownerId/farmId from the breeding and notifies the Owner", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [BREEDING_ROW] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rows: [ASSESSMENT_ROW] },
    {}, // notifyOwner's INSERT INTO notifications
  ]);
  const res = makeRes();

  await createMyAssessment(
    {
      user: { uid: "caretaker-uid" },
      userProfile: { displayName: "Ana" },
      body: { breedingId: "b1", ...VALID_FORM },
    },
    res
  );

  assert.equal(res.statusCode, 201);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "healthAssessmentCreated"); // type
  assert.equal(notifyCall.params[1], "farm-1"); // farm_id
  assert.equal(notifyCall.params[2], "owner-1"); // owner_id
});

// ── updateAssessment (Owner) ─────────────────────────────────────────────

test("updateAssessment — 404 when not found / wrong farm", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await updateAssessment({ params: { id: "a1" }, ...REQ, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("updateAssessment — 400 on an invalid checklist answer", async () => {
  queuePool([{ rows: [ASSESSMENT_ROW] }]);
  const res = makeRes();
  await updateAssessment({ params: { id: "a1" }, ...REQ, body: { movement: "bogus" } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateAssessment — recomputes risk from the merged form when only one field changes", async () => {
  queuePool([
    { rows: [ASSESSMENT_ROW] },
    { rows: [{ ...ASSESSMENT_ROW, appetite: "no-appetite", risk_level: "medium", risk_indicators: ["No appetite"] }] },
    { rows: [{ assigned_to: null }] }, // meaningful change — sow lookup, no caretaker assigned
  ]);
  const res = makeRes();

  await updateAssessment({ params: { id: "a1" }, ...REQ, body: { appetite: "no-appetite" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.assessment.riskLevel, "medium");
});

test("updateAssessment — sets actionTaken and re-stamps actionTakenBy", async () => {
  queuePool([
    { rows: [ASSESSMENT_ROW] },
    { rows: [{ ...ASSESSMENT_ROW, action_taken: "Gave electrolytes", action_taken_by: "Kurt • Owner" }] },
    { rows: [{ assigned_to: null }] }, // meaningful change — sow lookup, no caretaker assigned
  ]);
  const res = makeRes();

  await updateAssessment(
    {
      params: { id: "a1" },
      ...REQ,
      body: { actionTaken: "Gave electrolytes" },
      userProfile: { displayName: "Kurt", role: "Owner" },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.assessment.actionTaken, "Gave electrolytes");
  assert.equal(res.body.assessment.actionTakenBy, "Kurt • Owner");
});

test("updateAssessment — a meaningful change tells nobody else (no sow's caretaker any more)", async () => {
  const calls = queuePool([
    { rows: [ASSESSMENT_ROW] }, // getOwned
    { rows: [{ ...ASSESSMENT_ROW, appetite: "no-appetite", risk_level: "medium" }] }, // UPDATE
  ]);
  const res = makeRes();

  await updateAssessment({ params: { id: "a1" }, ...REQ, body: { appetite: "no-appetite" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateAssessment — a no-op update (same value re-sent) sends no notification", async () => {
  const calls = queuePool([
    { rows: [ASSESSMENT_ROW] }, // getOwned — appetite is already "normal"
    { rows: [ASSESSMENT_ROW] }, // UPDATE (no real change)
  ]);
  const res = makeRes();

  await updateAssessment({ params: { id: "a1" }, ...REQ, body: { appetite: "normal" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateAssessment — a notes/photos-only edit is not meaningful, sends no notification", async () => {
  const calls = queuePool([
    { rows: [ASSESSMENT_ROW] },
    { rows: [{ ...ASSESSMENT_ROW, notes: "keeping an eye on her" }] },
  ]);
  const res = makeRes();

  await updateAssessment({ params: { id: "a1" }, ...REQ, body: { notes: "keeping an eye on her" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateAssessment — 400 when photos exceeds the limit on edit", async () => {
  queuePool([{ rows: [ASSESSMENT_ROW] }]);
  const res = makeRes();
  const photos = Array(6).fill("data:image/png;base64,aaa");
  await updateAssessment({ params: { id: "a1" }, ...REQ, body: { photos } }, res);
  assert.equal(res.statusCode, 400);
});

// ── updateMyAssessment (Caretaker) ───────────────────────────────────────

test("updateMyAssessment — 404 when the sow is no longer assigned to the caller", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [MY_TODAY_ROW] },
    { rows: [{ assigned_to: "someone-else" }] },
  ]);
  const res = makeRes();
  await updateMyAssessment({ params: { id: "a1" }, user: { uid: "caretaker-uid" }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("updateMyAssessment — 403 on the Owner's check, or their own from another day", async () => {
  for (const row of [ASSESSMENT_ROW, { ...MY_TODAY_ROW, assessment_date: "2026-03-01" }]) {
    queuePool([
      { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
      { rows: [row] },
      { rows: [{ farm_id: "farm-1", archived: false }] },
    ]);
    const res = makeRes();
    await updateMyAssessment({ params: { id: "a1" }, user: { uid: "caretaker-uid" }, body: { notes: "x" } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, "NOT_YOUR_CHECK_TODAY");
  }
});

test("updateMyAssessment — what was done: 403 on someone else's, allowed when still empty", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...ASSESSMENT_ROW, action_taken: "Called the vet", action_taken_by_uid: "owner-1" }] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
  ]);
  const blocked = makeRes();
  await updateMyAssessment({ params: { id: "a1" }, user: { uid: "caretaker-uid" }, body: { actionTaken: "Nothing yet" } }, blocked);
  assert.equal(blocked.statusCode, 403);
  assert.equal(blocked.body.code, "ACTION_BY_SOMEONE_ELSE");

  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...ASSESSMENT_ROW, action_taken: "" }] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rows: [{ ...ASSESSMENT_ROW, action_taken: "Called the vet" }] },
  ]);
  const ok = makeRes();
  await updateMyAssessment({ params: { id: "a1" }, user: { uid: "caretaker-uid" }, body: { actionTaken: "Called the vet" } }, ok);
  assert.equal(ok.statusCode, 200);
});

test("updateMyAssessment — 200 on a valid edit", async () => {
  queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [MY_TODAY_ROW] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rows: [{ ...ASSESSMENT_ROW, notes: "looking better" }] },
  ]);
  const res = makeRes();
  await updateMyAssessment(
    { params: { id: "a1" }, user: { uid: "caretaker-uid" }, body: { notes: "looking better" } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.assessment.notes, "looking better");
});

test("updateMyAssessment — a notes-only edit is not meaningful, sends no notification to the Owner", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [MY_TODAY_ROW] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rows: [{ ...ASSESSMENT_ROW, notes: "looking better" }] },
  ]);
  const res = makeRes();
  await updateMyAssessment(
    { params: { id: "a1" }, user: { uid: "caretaker-uid" }, body: { notes: "looking better" } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateMyAssessment — a meaningful change (checklist field) notifies the Owner, not the Caretaker themselves", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [MY_TODAY_ROW] },
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rows: [{ ...ASSESSMENT_ROW, movement: "difficulty-walking", risk_level: "medium" }] }, // UPDATE
    {}, // notifyOwner's INSERT INTO notifications
  ]);
  const res = makeRes();
  await updateMyAssessment(
    {
      params: { id: "a1" },
      user: { uid: "caretaker-uid" },
      body: { movement: "difficulty-walking" },
      userProfile: { displayName: "Maria", email: "maria@example.com" },
    },
    res
  );
  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "healthAssessmentUpdated");
  // notifyOwner's own INSERT targets owner_id, not caretaker_id — confirms
  // the Caretaker who made the edit is never the recipient of their own change.
  assert.equal(notifyCall.params[2], ASSESSMENT_ROW.owner_id);
});

test("updateMyAssessment — a no-op update (same value re-sent) sends no notification", async () => {
  const calls = queuePool([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [MY_TODAY_ROW] }, // movement is already "normal"
    { rows: [{ farm_id: "farm-1", archived: false }] },
    { rows: [MY_TODAY_ROW] }, // UPDATE (no real change)
  ]);
  const res = makeRes();
  await updateMyAssessment(
    { params: { id: "a1" }, user: { uid: "caretaker-uid" }, body: { movement: "normal" } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

// ── deleteAssessment ─────────────────────────────────────────────────────

test("deleteAssessment — 404 when the assessment doesn't exist in this farm", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await deleteAssessment({ params: { id: "a1" }, ...REQ }, res);
  assert.equal(res.statusCode, 404);
});

test("deleteAssessment — 200 deleting an assessment that is NOT the latest for its breeding sends no notification", async () => {
  const calls = queuePool([
    { rows: [ASSESSMENT_ROW] }, // getOwned
    { rows: [{ x: 1 }] }, // a newer assessment exists for this breeding — NOT latest
    { rowCount: 1 }, // DELETE
  ]);
  const res = makeRes();
  await deleteAssessment({ params: { id: "a1" }, ...REQ }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("deleteAssessment — deleting the LATEST assessment tells nobody else (no sow's caretaker any more)", async () => {
  const calls = queuePool([
    { rows: [ASSESSMENT_ROW] }, // getOwned
    { rows: [] }, // no newer assessment — this WAS the latest
    { rowCount: 1 }, // DELETE
  ]);
  const res = makeRes();
  await deleteAssessment({ params: { id: "a1" }, ...REQ }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("deleteAssessment — deleting the latest assessment with no assigned Caretaker sends no notification", async () => {
  const calls = queuePool([
    { rows: [ASSESSMENT_ROW] },
    { rows: [] },
    { rowCount: 1 },
    { rows: [{ assigned_to: null }] },
  ]);
  const res = makeRes();
  await deleteAssessment({ params: { id: "a1" }, ...REQ }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("deleteAssessment — an assessment with no breeding_id is treated as not materially latest (no notification)", async () => {
  const calls = queuePool([
    { rows: [{ ...ASSESSMENT_ROW, breeding_id: null }] }, // getOwned
    { rowCount: 1 }, // DELETE — no "newer rows" query since breeding_id is null
  ]);
  const res = makeRes();
  await deleteAssessment({ params: { id: "a1" }, ...REQ }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateAssessment — Action Taken also records the account that saved it", async () => {
  const calls = queuePool([
    { rows: [ASSESSMENT_ROW] },
    { rows: [{ ...ASSESSMENT_ROW, action_taken: "Called the vet", action_taken_by: "Kurt • Owner", action_taken_by_uid: REQ.user.uid }] },
    { rows: [{ assigned_to: null }] },
  ]);
  const res = makeRes();

  await updateAssessment(
    { params: { id: "a1" }, ...REQ, body: { actionTaken: "Called the vet" }, userProfile: { displayName: "Kurt", role: "Owner" } },
    res
  );

  const update = calls.find((c) => /UPDATE health_assessments/.test(c.sql));
  assert.match(update.sql, /action_taken_by_uid = \$\d+/);
  assert.ok(update.params.includes(REQ.user.uid));
  assert.equal(res.body.assessment.actionTakenByUid, REQ.user.uid);
});

test("serialized assessment: daysAfterFarrowing only for an After Farrowing assessment", async () => {
  queuePool([
    { rows: [ASSESSMENT_ROW] },
    { rows: [{ ...ASSESSMENT_ROW, assessment_date: "2026-10-12", cycle_farrowing_date: "2026-10-07" }] },
    { rows: [{ assigned_to: null }] },
  ]);
  const res = makeRes();
  await updateAssessment({ params: { id: "a1" }, ...REQ, body: { notes: "x" } }, res);
  assert.equal(res.body.assessment.daysAfterFarrowing, 5);

  queuePool([
    { rows: [ASSESSMENT_ROW] },
    { rows: [{ ...ASSESSMENT_ROW, cycle_farrowing_date: null }] },
    { rows: [{ assigned_to: null }] },
  ]);
  const res2 = makeRes();
  await updateAssessment({ params: { id: "a1" }, ...REQ, body: { notes: "x" } }, res2);
  assert.equal(res2.body.assessment.daysAfterFarrowing, null);
});

test("buildOwnerNotification — a caretaker's written action rides along, so the Owner sees what was done", () => {
  const { buildOwnerNotification } = require("../src/controllers/healthAssessmentController");
  const n = buildOwnerNotification("healthAssessmentUpdated", {
    caretakerName: "Kurtaker",
    sowNumber: "AUG 31",
    riskLevel: "high",
    actionTaken: "Informed the owner; Gave medication",
  });
  assert.equal(n.data.actionTaken, "Informed the owner; Gave medication");
  // A plain edit: no action text.
  assert.equal(buildOwnerNotification("healthAssessmentUpdated", { caretakerName: "K" }).data.actionTaken, undefined);
});
