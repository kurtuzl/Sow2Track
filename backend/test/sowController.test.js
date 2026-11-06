// sowController (PostgreSQL) behavior tests. Same stubbing approach as
// boarController.test.js/farmController.test.js: the shared pool's .query()
// is reassigned to a response queue consumed in call order. No real database
// connection is made — this controller no longer touches Firestore at all
// (the assignment notification writes to PostgreSQL, and deleteSow's old
// Firestore fallback has been removed — see this migration's report).

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  getSows,
  getSowById,
  getMySows,
  getFarmVisibleSows,
  getFarmVisibleSowById,
  createSow,
  updateSow,
  deleteSow,
  archiveEffects,
  isAssignableCaretaker,
  serializeFarmVisibleSow,
  buildCaretakerNotification,
  shouldNotifyAssignment,
} = require("../src/controllers/sowController");
const { manilaToday } = require("../src/utils/gestation");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };

function queueResponses(responses) {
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
  const err = new Error('duplicate key value violates unique constraint "uq_sow_tag_per_farm"');
  err.code = "23505";
  return err;
}

function foreignKeyViolation() {
  const err = new Error('update or delete on table "sows" violates foreign key constraint');
  err.code = "23503";
  return err;
}

const SAMPLE_ROW = {
  id: "s1",
  tag_id: "SOW-01",
  breed: "Yorkshire",
  weight: "150kg",
  status: "Open",
  notes: "",
  previous_gestation_days: null,
  archived: false,
  archived_at: null,
  assigned_to: null,
  farm_id: "farm-1",
  owner_id: "owner-1",
  created_at: new Date("2026-01-15T00:00:00.000Z"),
};

// ── Pure helpers ─────────────────────────────────────────────────────────

test("isAssignableCaretaker — true for an active caretaker on the same farm/owner", () => {
  assert.equal(
    isAssignableCaretaker({ farm_id: "farm-1", owner_id: "owner-1", status: "active" }, REQ),
    true
  );
});

test("isAssignableCaretaker — false for a pending or declined caretaker", () => {
  assert.equal(
    isAssignableCaretaker({ farm_id: "farm-1", owner_id: "owner-1", status: "pending" }, REQ),
    false
  );
  assert.equal(
    isAssignableCaretaker({ farm_id: "farm-1", owner_id: "owner-1", status: "declined" }, REQ),
    false
  );
});

test("isAssignableCaretaker — false for a different farm or owner", () => {
  assert.equal(
    isAssignableCaretaker({ farm_id: "farm-2", owner_id: "owner-1", status: "active" }, REQ),
    false
  );
  assert.equal(
    isAssignableCaretaker({ farm_id: "farm-1", owner_id: "owner-2", status: "active" }, REQ),
    false
  );
});

test("isAssignableCaretaker — false for a missing row", () => {
  assert.equal(isAssignableCaretaker(null, REQ), false);
  assert.equal(isAssignableCaretaker(undefined, REQ), false);
});

test("buildCaretakerNotification — builds the sowAssigned payload", () => {
  assert.deepEqual(buildCaretakerNotification("sowAssigned", { sowId: "s1", tagId: "SOW-01" }), {
    type: "sowAssigned",
    sowId: "s1",
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: { tagId: "SOW-01" },
  });
});

test("buildCaretakerNotification — builds the sowUnassigned payload", () => {
  assert.deepEqual(buildCaretakerNotification("sowUnassigned", { sowId: "s1", tagId: "SOW-01" }), {
    type: "sowUnassigned",
    sowId: "s1",
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: { tagId: "SOW-01" },
  });
});

test("buildCaretakerNotification — null for any other type (taskAssigned: a task that moved with the sow)", () => {
  assert.equal(buildCaretakerNotification("breedingConfirmed", {}), null);
  assert.equal(buildCaretakerNotification("taskAssigned", { taskId: "t1", taskTitle: "x" }).taskId, "t1");
});

test("shouldNotifyAssignment — true only when actually changed to a real caretaker", () => {
  assert.equal(shouldNotifyAssignment(null, "c1"), true);
  assert.equal(shouldNotifyAssignment("c1", "c2"), true);
});

test("shouldNotifyAssignment — false when unchanged, unassigned, or untouched", () => {
  assert.equal(shouldNotifyAssignment("c1", "c1"), false);
  assert.equal(shouldNotifyAssignment("c1", null), false);
  assert.equal(shouldNotifyAssignment("c1", undefined), false);
});

// ── getSows ──────────────────────────────────────────────────────────────

test("getSows — returns sows scoped to req.farmId, serialized to the API shape", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }]);
  const res = makeRes();

  await getSows({ farmId: "farm-1" }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.sows, [
    {
      id: "s1",
      tagId: "SOW-01",
      idType: null,
      looks: "",
      pen: "",
      breed: "Yorkshire",
      weight: "150kg",
      status: "Open",
      notes: "",
      previousGestationDays: null,
      archived: false,
      archivedAt: null,
      archiveReason: null,
      archiveNote: null,
      leftOn: null,
      archiveWhy: null,
      assignedTo: null,
      farmId: "farm-1",
      ownerId: "owner-1",
      createdAt: "2026-01-15T00:00:00.000Z",
    },
  ]);
});

test("getSows — 500 on a database failure", async () => {
  queueResponses([new Error("connection lost")]);
  const res = makeRes();

  await getSows({ farmId: "farm-1" }, res);

  assert.equal(res.statusCode, 500);
});

// ── getSowById ───────────────────────────────────────────────────────────

test("getSowById — 404 when missing", async () => {
  queueResponses([{ rows: [] }]);
  const res = makeRes();

  await getSowById({ params: { id: "missing" }, ...REQ }, res);

  assert.equal(res.statusCode, 404);
});

test("getSowById — 404 when it belongs to a different farm", async () => {
  queueResponses([{ rows: [{ ...SAMPLE_ROW, farm_id: "farm-2" }] }]);
  const res = makeRes();

  await getSowById({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 404);
});

test("getSowById — 200 for a sow in the active farm", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }]);
  const res = makeRes();

  await getSowById({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.sow.tagId, "SOW-01");
});

// ── getMySows ────────────────────────────────────────────────────────────

test("getMySows — 404 when the caller has no active caretaker relationship", async () => {
  queueResponses([{ rows: [] }]);
  const res = makeRes();

  await getMySows({ user: { uid: "caretaker-uid" } }, res);

  assert.equal(res.statusCode, 404);
});

test("getMySows — 404 when the only relationship found is not active", async () => {
  queueResponses([{ rows: [{ id: "c1", farm_id: "farm-1", status: "pending" }] }]);
  const res = makeRes();

  await getMySows({ user: { uid: "caretaker-uid" } }, res);

  assert.equal(res.statusCode, 404);
});

test("getMySows — 200 with sows assigned to the caller's own caretaker row", async () => {
  queueResponses([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
  ]);
  const res = makeRes();

  await getMySows({ user: { uid: "caretaker-uid" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.sows[0].assignedTo, "c1");
});

// ── serializeFarmVisibleSow (pure) ───────────────────────────────────────

test("serializeFarmVisibleSow — carries assignmentStatus/assignedToName through on top of serializeSow's own shape", () => {
  const serialized = serializeFarmVisibleSow({
    ...SAMPLE_ROW,
    assigned_to: "c2",
    assignment_status: "other",
    assigned_to_name: "Maria",
  });
  assert.equal(serialized.assignmentStatus, "other");
  assert.equal(serialized.assignedToName, "Maria");
  assert.equal(serialized.tagId, "SOW-01");
});

test("serializeFarmVisibleSow — assignedToName is null when there is no assignment", () => {
  const serialized = serializeFarmVisibleSow({
    ...SAMPLE_ROW,
    assignment_status: "unassigned",
    assigned_to_name: null,
  });
  assert.equal(serialized.assignedToName, null);
});

// ── getFarmVisibleSows ───────────────────────────────────────────────────

test("getFarmVisibleSows — 404 when the caller has no active caretaker relationship", async () => {
  queueResponses([{ rows: [] }]);
  const res = makeRes();
  await getFarmVisibleSows({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 404);
});

test("getFarmVisibleSows — 200 returns every non-archived sow of the caller's farm (caretakers work on the whole farm)", async () => {
  const calls = queueResponses([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    {
      rows: [
        { ...SAMPLE_ROW, id: "s1", farm_id: "farm-1", archived: false, assigned_to: "c1", assignment_status: "mine", assigned_to_name: null },
        { ...SAMPLE_ROW, id: "s2", farm_id: "farm-1", archived: false, assigned_to: "c2", assignment_status: "other", assigned_to_name: "Maria" },
        { ...SAMPLE_ROW, id: "s3", farm_id: "farm-1", archived: false, assigned_to: null, assignment_status: "unassigned", assigned_to_name: null },
        // Defense in depth: another farm's or an archived sow is still dropped.
        { ...SAMPLE_ROW, id: "s4", farm_id: "farm-2", archived: false },
        { ...SAMPLE_ROW, id: "s5", farm_id: "farm-1", archived: true },
      ],
    },
  ]);
  const res = makeRes();

  await getFarmVisibleSows({ user: { uid: "caretaker-uid" } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.sows.map((s) => s.id), ["s1", "s2", "s3"]);
  // The query scopes to this caretaker's own farm and non-archived — never
  // accepts farm_id from the client, and no longer filters by assignment.
  const sowQuery = calls.find((c) => /FROM sows/.test(c.sql));
  assert.match(sowQuery.sql, /s\.farm_id = \$1/);
  assert.match(sowQuery.sql, /NOT s\.archived/);
  assert.doesNotMatch(sowQuery.sql.split("WHERE")[1], /assigned_to/);
});

test("getFarmVisibleSowById — 404 when the caller has no active caretaker relationship", async () => {
  queueResponses([{ rows: [] }]);
  const res = makeRes();
  await getFarmVisibleSowById({ user: { uid: "caretaker-uid" }, params: { id: "s1" } }, res);
  assert.equal(res.statusCode, 404);
});

test("getFarmVisibleSowById — 404 for a sow in another farm (no information leak)", async () => {
  queueResponses([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, farm_id: "farm-2", assignment_status: "unassigned", assigned_to_name: null }] },
  ]);
  const res = makeRes();
  await getFarmVisibleSowById({ user: { uid: "caretaker-uid" }, params: { id: "s1" } }, res);
  assert.equal(res.statusCode, 404);
});

test("getFarmVisibleSowById — 404 for an archived sow", async () => {
  queueResponses([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, archived: true, assignment_status: "unassigned", assigned_to_name: null }] },
  ]);
  const res = makeRes();
  await getFarmVisibleSowById({ user: { uid: "caretaker-uid" }, params: { id: "s1" } }, res);
  assert.equal(res.statusCode, 404);
});

test("getFarmVisibleSowById — 200 for an unassigned sow of the caller's own farm", async () => {
  queueResponses([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, farm_id: "farm-1", archived: false, assigned_to: null, assignment_status: "unassigned", assigned_to_name: null }] },
  ]);
  const res = makeRes();
  await getFarmVisibleSowById({ user: { uid: "caretaker-uid" }, params: { id: "s1" } }, res);
  assert.equal(res.statusCode, 200);
});

test("getFarmVisibleSowById — 200 for a sow (formerly) assigned to another caretaker; 404 for an archived one", async () => {
  queueResponses([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, farm_id: "farm-1", archived: false, assigned_to: "c2", assignment_status: "other", assigned_to_name: "Maria" }] },
  ]);
  let res = makeRes();
  await getFarmVisibleSowById({ user: { uid: "caretaker-uid" }, params: { id: "s1" } }, res);
  assert.equal(res.statusCode, 200);
  queueResponses([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, farm_id: "farm-1", archived: true }] },
  ]);
  res = makeRes();
  await getFarmVisibleSowById({ user: { uid: "caretaker-uid" }, params: { id: "s1" } }, res);
  assert.equal(res.statusCode, 404);
});

test("getFarmVisibleSowById — 200 for the caller's own assigned sow", async () => {
  queueResponses([
    { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, farm_id: "farm-1", archived: false, assigned_to: "c1", assignment_status: "mine", assigned_to_name: null }] },
  ]);
  const res = makeRes();
  await getFarmVisibleSowById({ user: { uid: "caretaker-uid" }, params: { id: "s1" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.sow.assignmentStatus, "mine");
});

// ── createSow ────────────────────────────────────────────────────────────

test("createSow — 400 when tagId is missing", async () => {
  const res = makeRes();
  await createSow({ ...REQ, body: { tagId: "   " } }, res);
  assert.equal(res.statusCode, 400);
});

test("createSow — 400 when previousGestationDays is out of range", async () => {
  const res = makeRes();
  await createSow({ ...REQ, body: { tagId: "SOW-02", previousGestationDays: 999 } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /previousGestationDays/);
});

test("createSow — 201 and the created sow on success", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }]);
  const res = makeRes();

  await createSow({ ...REQ, body: { tagId: "SOW-01" } }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.sow.tagId, "SOW-01");
});

test("createSow — 409 on a duplicate tag (DB unique-constraint violation)", async () => {
  queueResponses([uniqueViolation()]);
  const res = makeRes();

  await createSow({ ...REQ, body: { tagId: "SOW-01" } }, res);

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /already exists/);
});

// ── updateSow ────────────────────────────────────────────────────────────

test("updateSow — 404 when the sow doesn't belong to the active farm", async () => {
  queueResponses([{ rows: [{ ...SAMPLE_ROW, farm_id: "farm-2" }] }]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: {} }, res);

  assert.equal(res.statusCode, 404);
});

test("updateSow — 400 when tagId is set to an empty string", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { tagId: "  " } }, res);

  assert.equal(res.statusCode, 400);
});

test("updateSow — 200 on a plain field edit", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }, { rows: [{ ...SAMPLE_ROW, breed: "Landrace" }] }]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { breed: "Landrace" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.sow.breed, "Landrace");
});

test("updateSow — 409 when renaming to a tag already used in the farm", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }, uniqueViolation()]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { tagId: "SOW-TAKEN" } }, res);

  assert.equal(res.statusCode, 409);
});

test("updateSow — archiving sets archivedAt; restoring clears it", async () => {
  queueResponses([
    { rows: [SAMPLE_ROW] },
    { rows: [{ ...SAMPLE_ROW, archived: true, archived_at: new Date("2026-02-01T00:00:00.000Z") }] },
  ]);
  const ended = [];
  const saved = archiveEffects.endActivePregnancies;
  archiveEffects.endActivePregnancies = async (sowId, farmId) => ended.push([sowId, farmId]);
  const res = makeRes();
  try {
    await updateSow({ params: { id: "s1" }, ...REQ, body: { archived: true } }, res);
  } finally {
    archiveEffects.endActivePregnancies = saved;
  }

  assert.equal(res.body.sow.archived, true);
  assert.equal(res.body.sow.archivedAt, "2026-02-01T00:00:00.000Z");
  // Archived (died / sold): a pregnancy she's in ends.
  assert.deepEqual(ended, [["s1", "farm-1"]]);
});

test("updateSow — archiving saves why she left; restoring clears it; a wrong reason is refused", async () => {
  const saved = archiveEffects.endActivePregnancies;
  archiveEffects.endActivePregnancies = async () => 0;
  try {
    let calls = queueResponses([
      { rows: [SAMPLE_ROW] },
      { rows: [{ ...SAMPLE_ROW, archived: true, archive_reason: "sold" }] },
    ]);
    let res = makeRes();
    await updateSow({ params: { id: "s1" }, ...REQ, body: { archived: true, archiveReason: "sold" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.sow.archiveReason, "sold");
    assert.match(calls[1].sql, /archive_reason = \$\d+/);
    assert.ok(calls[1].params.includes("sold"));

    // Restored: the reason is cleared.
    calls = queueResponses([
      { rows: [{ ...SAMPLE_ROW, archived: true, archive_reason: "sold" }] },
      { rows: [{ ...SAMPLE_ROW, archived: false, archive_reason: null }] },
    ]);
    res = makeRes();
    await updateSow({ params: { id: "s1" }, ...REQ, body: { archived: false } }, res);
    assert.equal(res.body.sow.archiveReason, null);
    assert.match(calls[1].sql, /archive_reason = \$\d+/);
    assert.ok(!calls[1].params.includes("sold"));

    queueResponses([{ rows: [SAMPLE_ROW] }]);
    res = makeRes();
    await updateSow({ params: { id: "s1" }, ...REQ, body: { archived: true, archiveReason: "lost" } }, res);
    assert.equal(res.statusCode, 400);
  } finally {
    archiveEffects.endActivePregnancies = saved;
  }
});

test("updateSow — archiving saves the day she left (today when not sent), what happened and a note; wrong ones are refused", async () => {
  const saved = archiveEffects.endActivePregnancies;
  archiveEffects.endActivePregnancies = async () => 0;
  try {
    let calls = queueResponses([
      { rows: [SAMPLE_ROW] },
      {
        rows: [
          { ...SAMPLE_ROW, archived: true, archive_reason: "died", left_on: new Date(2026, 1, 3), archive_why: "sick", archive_note: "Found weak" },
        ],
      },
    ]);
    let res = makeRes();
    await updateSow(
      {
        params: { id: "s1" },
        ...REQ,
        body: { archived: true, archiveReason: "died", leftOn: "2026-02-03", archiveWhy: "sick", archiveNote: " Found weak " },
      },
      res,
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.sow.leftOn, "2026-02-03");
    assert.equal(res.body.sow.archiveWhy, "sick");
    assert.equal(res.body.sow.archiveNote, "Found weak");
    assert.match(calls[1].sql, /left_on = \$\d+/);
    assert.match(calls[1].sql, /archive_why = \$\d+/);
    for (const v of ["2026-02-03", "sick", "Found weak"]) assert.ok(calls[1].params.includes(v), v);

    // No day sent (an older app): today.
    calls = queueResponses([{ rows: [SAMPLE_ROW] }, { rows: [{ ...SAMPLE_ROW, archived: true, archive_reason: "sold" }] }]);
    await updateSow({ params: { id: "s1" }, ...REQ, body: { archived: true, archiveReason: "sold" } }, makeRes());
    assert.ok(calls[1].params.includes(manilaToday()));

    // Refused: a future day, a day before she was added, a choice not of that reason.
    for (const body of [
      { leftOn: "2999-01-01" },
      { leftOn: "2025-12-31" },
      { archiveWhy: "old" },
      { archiveWhy: "nope" },
      { archiveWhy: "other" },
    ]) {
      queueResponses([{ rows: [SAMPLE_ROW] }]);
      res = makeRes();
      await updateSow({ params: { id: "s1" }, ...REQ, body: { archived: true, archiveReason: "died", ...body } }, res);
      assert.equal(res.statusCode, 400, JSON.stringify(body));
    }
  } finally {
    archiveEffects.endActivePregnancies = saved;
  }
});

test("updateSow — archiving takes her off her caretaker's list, removes her open tasks, tells the caretaker once", async () => {
  const savedEnd = archiveEffects.endActivePregnancies;
  const savedRemove = archiveEffects.removeOpenTasks;
  const removed = [];
  archiveEffects.endActivePregnancies = async () => 0;
  archiveEffects.removeOpenTasks = async (sowId, farmId) => removed.push([sowId, farmId]);
  try {
    const calls = queueResponses([
      { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
      { rows: [{ ...SAMPLE_ROW, archived: true, archive_reason: "sold", assigned_to: null }] },
      { rows: [] }, // the caretaker's notification
    ]);
    const res = makeRes();
    await updateSow({ params: { id: "s1" }, ...REQ, body: { archived: true, archiveReason: "sold" } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(calls[1].sql, /assigned_to = NULL/);
    assert.equal(res.body.sow.assignedTo, null);
    assert.deepEqual(removed, [["s1", "farm-1"]]);
    const note = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
    assert.ok(note, "the caretaker is told");
    assert.equal(note.params[0], "sowUnassigned");
    assert.equal(note.params[2], "c1");
    assert.deepEqual(JSON.parse(note.params[7]), { tagId: SAMPLE_ROW.tag_id, archived: true, archiveReason: "sold" });
  } finally {
    archiveEffects.endActivePregnancies = savedEnd;
    archiveEffects.removeOpenTasks = savedRemove;
  }
});

test("updateSow — an already-archived sow, or a plain edit, ends no pregnancy", async () => {
  const ended = [];
  const saved = archiveEffects.endActivePregnancies;
  archiveEffects.endActivePregnancies = async (sowId) => ended.push(sowId);
  try {
    queueResponses([{ rows: [{ ...SAMPLE_ROW, archived: true }] }, { rows: [{ ...SAMPLE_ROW, archived: true }] }]);
    await updateSow({ params: { id: "s1" }, ...REQ, body: { archived: true } }, makeRes());
    queueResponses([{ rows: [SAMPLE_ROW] }, { rows: [SAMPLE_ROW] }]);
    await updateSow({ params: { id: "s1" }, ...REQ, body: { notes: "x" } }, makeRes());
  } finally {
    archiveEffects.endActivePregnancies = saved;
  }
  assert.deepEqual(ended, []);
});

test("updateSow — 400 when assigning an archived sow", async () => {
  queueResponses([{ rows: [{ ...SAMPLE_ROW, archived: true }] }]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: "c1" } }, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /archived sow/);
});

test("updateSow — 400 when the caretaker is not found or not active", async () => {
  queueResponses([{ rows: [SAMPLE_ROW] }, { rows: [] }]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: "c1" } }, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Caretaker not found/);
});

test("updateSow — 200 on a valid assignment and sends a caretaker notification", async () => {
  const calls = queueResponses([
    { rows: [SAMPLE_ROW] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: "c1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.sow.assignedTo, "c1");
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "sowAssigned"); // type
  assert.equal(notifyCall.params[2], "c1"); // caretaker_id
});

test("updateSow — unassigning (null) notifies the PREVIOUS caretaker", async () => {
  const calls = queueResponses([
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: null }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: null } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT to the previous caretaker");
  assert.equal(notifyCall.params[0], "sowUnassigned"); // type
  assert.equal(notifyCall.params[2], "c1"); // caretaker_id (the PREVIOUS assignee)
});

test("updateSow — reassigning to a different caretaker notifies BOTH the new and previous caretaker", async () => {
  const calls = queueResponses([
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c2" }] },
    {}, // notifyCaretaker(c2, "sowAssigned")
    {}, // notifyCaretaker(c1, "sowUnassigned")
  ]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: "c2" } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCalls = calls.filter((c) => /INSERT INTO notifications/.test(c.sql));
  assert.equal(notifyCalls.length, 2);
  assert.equal(notifyCalls[0].params[0], "sowAssigned");
  assert.equal(notifyCalls[0].params[2], "c2");
  assert.equal(notifyCalls[1].params[0], "sowUnassigned");
  assert.equal(notifyCalls[1].params[2], "c1");
});

test("updateSow — re-saving the SAME assignee sends no unassign/reassign notification", async () => {
  const calls = queueResponses([
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
  ]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: "c1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("updateSow — reassigning moves her OPEN tasks from the previous caretaker to the new one (and tells them)", async () => {
  const calls = queueResponses([
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c2" }] },
    { rows: [{ id: "t1", title: "Heat check - AYUN" }, { id: "t2", title: "Health Assessment - AYUN" }] }, // UPDATE tasks
    {}, // sowAssigned (c2)
    {}, // sowUnassigned (c1) — says 2 tasks moved
    {}, // taskAssigned t1
    {}, // taskAssigned t2
  ]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: "c2" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.movedTasks, 2);
  const move = calls.find((c) => /UPDATE tasks SET assigned_to/.test(c.sql));
  assert.match(move.sql, /completed = false/);
  assert.deepEqual(move.params, ["c2", "farm-1", "s1", "c1"]);
  // The previous caretaker no longer records her farrowing.
  const handover = calls.find((c) => /UPDATE breedings SET farrowing_caretaker_id = NULL/.test(c.sql));
  assert.deepEqual(handover.params, ["s1", "c1"]);
  const taskNotes = calls.filter((c) => /INSERT INTO notifications/.test(c.sql) && c.params[0] === "taskAssigned");
  assert.deepEqual(taskNotes.map((c) => [c.params[2], c.params[5]]), [["c2", "t1"], ["c2", "t2"]]);
  const gone = calls.find((c) => /INSERT INTO notifications/.test(c.sql) && c.params[0] === "sowUnassigned");
  assert.equal(JSON.parse(gone.params[7]).movedTasks, 2);
});

test("updateSow — unassigning (None) gives her open tasks back to the Owner (no task notification)", async () => {
  const calls = queueResponses([
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: null }] },
    { rows: [{ id: "t1", title: "Heat check - AYUN" }] }, // UPDATE tasks
    {}, // sowUnassigned (c1)
  ]);
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: null } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.movedTasks, 1);
  const move = calls.find((c) => /UPDATE tasks SET assigned_to/.test(c.sql));
  assert.deepEqual(move.params, [null, "farm-1", "s1", "c1"]);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql) && c.params[0] === "taskAssigned"), false);
});

test("updateSow — re-saving the same caretaker moves no tasks", async () => {
  const calls = queueResponses([
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
  ]);
  const res = makeRes();
  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: "c1" } }, res);
  assert.equal(calls.some((c) => /UPDATE tasks/.test(c.sql)), false);
});

// ── deleteSow ────────────────────────────────────────────────────────────

test("deleteSow — 404 when the sow doesn't belong to the active farm", async () => {
  queueResponses([{ rows: [{ farm_id: "farm-2", owner_id: "owner-1" }] }]);
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 404);
});

test("deleteSow — 409 when PostgreSQL breedings still reference the sow", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [{ "?column?": 1 }] }, // breedings check
    { rows: [] }, // health_assessments check
  ]);
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /cannot be deleted/);
  // Plain words: archive her — never "remove them first".
  assert.match(res.body.message, /Keep her archived/);
  assert.doesNotMatch(res.body.message, /Remove them/);
});

test("deleteSow — 409 when PostgreSQL health_assessments still reference the sow", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [{ "?column?": 1 }] },
  ]);
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
});

test("deleteSow — 200 when no history exists anywhere", async () => {
  const calls = queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [] },
    { rows: [] }, // no care marked done
    {}, // DELETE her open plans
    {}, // DELETE FROM sows
  ]);
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  // A gilt's open plans (e.g. deworming) go with her, before the sow.
  const plans = calls.findIndex((c) => /DELETE FROM vaccination_records WHERE sow_id = \$1 AND NOT completed/.test(c.sql));
  const sow = calls.findIndex((c) => /DELETE FROM sows/.test(c.sql));
  assert.ok(plans > 0 && plans < sow);
});

test("deleteSow — 409 with a plain message when care on her is marked done", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [] },
    { rows: [{ x: 1 }] },
  ]);
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /care marked as done/);
});

test("deleteSow — 409 if the DELETE itself hits a foreign-key violation (race fallback)", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [] },
    { rows: [] },
    {},
    foreignKeyViolation(),
  ]);
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
});
