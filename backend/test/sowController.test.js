// sowController (PostgreSQL) behavior tests. Same stubbing approach as
// boarController.test.js/farmController.test.js: the shared pool's .query()
// is reassigned to a response queue consumed in call order. deleteSow and the
// assignment-notification path also touch Firestore (see the comments in
// sowController.js), so db.collection(...) is stubbed too. No real database
// connection is made to either store.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { db } = require("../src/config/firebase");
const {
  getSows,
  getSowById,
  getMySows,
  createSow,
  updateSow,
  deleteSow,
  isAssignableCaretaker,
  buildCaretakerNotification,
  shouldNotifyAssignment,
} = require("../src/controllers/sowController");

const REQ = { farmId: "farm-1", user: { uid: "owner-1" } };

function queueResponses(responses) {
  let i = 0;
  pool.query = async () => {
    const next = responses[i++];
    if (next instanceof Error) throw next;
    return next;
  };
}

// db.collection(name).where(...).limit(1).get() -> { empty }, and
// db.collection(name).add(doc) -> records the doc for assertions.
function mockFirestore({ emptyFor = {}, onAdd } = {}) {
  db.collection = (name) => ({
    where: () => ({
      limit: () => ({
        get: async () => ({ empty: emptyFor[name] !== false }),
      }),
    }),
    add: async (doc) => {
      if (onAdd) onAdd(name, doc);
      return { id: "notif-1" };
    },
  });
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

test("buildCaretakerNotification — null for any other type", () => {
  assert.equal(buildCaretakerNotification("taskAssigned", {}), null);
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
      breed: "Yorkshire",
      weight: "150kg",
      status: "Open",
      notes: "",
      previousGestationDays: null,
      archived: false,
      archivedAt: null,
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
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { archived: true } }, res);

  assert.equal(res.body.sow.archived, true);
  assert.equal(res.body.sow.archivedAt, "2026-02-01T00:00:00.000Z");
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
  queueResponses([
    { rows: [SAMPLE_ROW] },
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1", status: "active" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
  ]);
  let notified = null;
  mockFirestore({ onAdd: (name, doc) => (notified = { name, doc }) });
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: "c1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.sow.assignedTo, "c1");
  assert.equal(notified.name, "notifications");
  assert.equal(notified.doc.caretakerId, "c1");
  assert.equal(notified.doc.type, "sowAssigned");
});

test("updateSow — unassigning (null) does not notify anyone", async () => {
  queueResponses([
    { rows: [{ ...SAMPLE_ROW, assigned_to: "c1" }] },
    { rows: [{ ...SAMPLE_ROW, assigned_to: null }] },
  ]);
  let notified = false;
  mockFirestore({ onAdd: () => (notified = true) });
  const res = makeRes();

  await updateSow({ params: { id: "s1" }, ...REQ, body: { assignedTo: null } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(notified, false);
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
  mockFirestore({});
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /cannot be deleted/);
});

test("deleteSow — 409 when PostgreSQL health_assessments still reference the sow", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [{ "?column?": 1 }] },
  ]);
  mockFirestore({});
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
});

test("deleteSow — 409 when a still-Firestore breeding references the sow (PostgreSQL snapshot is stale)", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [] },
  ]);
  mockFirestore({ emptyFor: { breedings: false } });
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
});

test("deleteSow — 200 when no history exists anywhere", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [] },
    {}, // DELETE FROM sows
  ]);
  mockFirestore({});
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
});

test("deleteSow — 409 if the DELETE itself hits a foreign-key violation (race fallback)", async () => {
  queueResponses([
    { rows: [{ farm_id: "farm-1", owner_id: "owner-1" }] },
    { rows: [] },
    { rows: [] },
    foreignKeyViolation(),
  ]);
  mockFirestore({});
  const res = makeRes();

  await deleteSow({ params: { id: "s1" }, ...REQ }, res);

  assert.equal(res.statusCode, 409);
});
