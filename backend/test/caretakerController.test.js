// Caretaker (Owner-side) unit tests. Same stubbing approach as
// farmController.test.js/sowController.test.js: the shared pool's .query()
// is reassigned to a response queue consumed in call order. No real database
// connection is made, and no Firestore mock is needed — this controller is
// pure PostgreSQL now (the two users.display_name/email lookups in
// serializeCaretaker/serializeCaretakerForSelf used to read Firestore while
// userController.js was unmigrated; both now read PostgreSQL).

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  normalizeEmail,
  isValidEmail,
  inFarm,
  pickUnlinkedCaretaker,
  pickLinkedCaretaker,
  hasActiveElsewhere,
  isActiveOnAnotherFarm,
  buildOwnerNotification,
  buildCaretakerInvitationNotification,
  buildCaretakerNotification,
  buildRemovedFromFarmNotification,
  listCaretakers,
  inviteCaretaker,
  resendInvitation,
  removeCaretaker,
  declineLeaveRequest,
  getMyCaretakerRecord,
  acceptInvitation,
  declineInvitation,
  acceptInvitationById,
  requestLeaveFarm,
  cancelLeaveRequest,
  setFarrowingPermission,
} = require("../src/controllers/caretakerController");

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

const CARETAKER_ROW = {
  id: "c1",
  farm_id: "farm-1",
  owner_id: "owner-1",
  email: "maria@farm.com",
  status: "pending",
  caretaker_uid: null,
  leave_request_status: null,
  leave_request_at: null,
  invited_at: new Date("2026-01-01T00:00:00.000Z"),
  joined_at: null,
  created_at: new Date("2026-01-01T00:00:00.000Z"),
};

test("normalizeEmail — trims and lowercases", () => {
  assert.equal(normalizeEmail("  Maria@Farm.COM  "), "maria@farm.com");
});

test("normalizeEmail — non-string input becomes an empty string", () => {
  assert.equal(normalizeEmail(undefined), "");
  assert.equal(normalizeEmail(null), "");
  assert.equal(normalizeEmail(42), "");
});

test("isValidEmail — accepts ordinary addresses", () => {
  assert.equal(isValidEmail("maria@farm.com"), true);
  assert.equal(isValidEmail("j.delacruz@sow2track.ph"), true);
});

test("isValidEmail — rejects malformed input", () => {
  assert.equal(isValidEmail(""), false);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail("missing-domain@"), false);
  assert.equal(isValidEmail("@missing-local.com"), false);
  assert.equal(isValidEmail("has spaces@farm.com"), false);
});

test("inFarm — matches only when both farm_id and owner_id match the request", () => {
  assert.equal(inFarm({ farm_id: "farm-1", owner_id: "owner-1" }, REQ), true);
  assert.equal(inFarm({ farm_id: "farm-2", owner_id: "owner-1" }, REQ), false);
  assert.equal(inFarm({ farm_id: "farm-1", owner_id: "owner-2" }, REQ), false);
});

test("inFarm — falsy for a missing document", () => {
  assert.equal(inFarm(null, REQ), false);
  assert.equal(inFarm(undefined, REQ), false);
});

test("pickUnlinkedCaretaker — picks the most recently invited unlinked candidate", () => {
  const older = { id: "c1", invitedAt: new Date("2026-01-01") };
  const newer = { id: "c2", invitedAt: new Date("2026-02-01") };
  assert.equal(pickUnlinkedCaretaker([older, newer]), newer);
  assert.equal(pickUnlinkedCaretaker([newer, older]), newer);
});

test("pickUnlinkedCaretaker — ignores candidates already linked to someone else", () => {
  const linked = { id: "c1", invitedAt: new Date("2026-02-01"), caretakerUid: "other-uid" };
  const unlinked = { id: "c2", invitedAt: new Date("2026-01-01") };
  assert.equal(pickUnlinkedCaretaker([linked, unlinked]), unlinked);
});

test("pickUnlinkedCaretaker — null when every candidate is already linked", () => {
  const a = { id: "c1", invitedAt: new Date(), caretakerUid: "uid-a" };
  const b = { id: "c2", invitedAt: new Date(), caretakerUid: "uid-b" };
  assert.equal(pickUnlinkedCaretaker([a, b]), null);
});

test("pickUnlinkedCaretaker — null for an empty list", () => {
  assert.equal(pickUnlinkedCaretaker([]), null);
});

test("pickUnlinkedCaretaker — tolerates Firestore Timestamp-shaped invitedAt (toMillis)", () => {
  const asTimestamp = (ms) => ({ toMillis: () => ms });
  const older = { id: "c1", invitedAt: asTimestamp(1000) };
  const newer = { id: "c2", invitedAt: asTimestamp(2000) };
  assert.equal(pickUnlinkedCaretaker([older, newer]), newer);
});

// ── Phase 11 — Owner-notify-on-Caretaker-action ─────────────────────────────

test("buildOwnerNotification — caretakerJoined", () => {
  const result = buildOwnerNotification("caretakerJoined", { caretakerName: "Maria Santos" });
  assert.deepEqual(result, {
    type: "caretakerJoined",
    sowId: null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: { caretakerName: "Maria Santos" },
  });
});

test("buildOwnerNotification — invitationDeclined", () => {
  const result = buildOwnerNotification("invitationDeclined", { caretakerName: "Maria Santos" });
  assert.equal(result.type, "invitationDeclined");
  assert.deepEqual(result.data, { caretakerName: "Maria Santos" });
});

test("buildOwnerNotification — caretakerLeaveRequested carries the sow/task counts", () => {
  const result = buildOwnerNotification("caretakerLeaveRequested", {
    caretakerName: "Maria Santos",
    assignedSowCount: 3,
    activeTaskCount: 2,
  });
  assert.equal(result.type, "caretakerLeaveRequested");
  assert.deepEqual(result.data, {
    caretakerName: "Maria Santos",
    assignedSowCount: 3,
    activeTaskCount: 2,
  });
});

test("buildOwnerNotification — caretakerLeaveRequested defaults missing counts to 0", () => {
  const result = buildOwnerNotification("caretakerLeaveRequested", { caretakerName: "Maria" });
  assert.deepEqual(result.data, { caretakerName: "Maria", assignedSowCount: 0, activeTaskCount: 0 });
});

test("buildOwnerNotification — missing caretakerName falls back to an empty string, never throws", () => {
  const result = buildOwnerNotification("caretakerJoined", {});
  assert.deepEqual(result.data, { caretakerName: "" });
});

test("buildOwnerNotification — unknown type returns null (this controller only builds its own 3 types)", () => {
  assert.equal(buildOwnerNotification("taskCompleted", { caretakerName: "Maria" }), null);
  assert.equal(buildOwnerNotification("farrowingRecorded", { caretakerName: "Maria" }), null);
  assert.equal(buildOwnerNotification("somethingElse", {}), null);
});

// ── Phase 12 — declined-blocks-re-invite / one-farm-rule / notification-based
//    invitation flow ─────────────────────────────────────────────────────────

test("pickLinkedCaretaker — prefers the active relationship over any pending one, regardless of order", () => {
  const pending = { id: "c1", status: "pending", invitedAt: new Date("2026-02-01") };
  const active = { id: "c2", status: "active", invitedAt: new Date("2026-01-01") };
  assert.equal(pickLinkedCaretaker([pending, active]), active);
  assert.equal(pickLinkedCaretaker([active, pending]), active);
});

test("pickLinkedCaretaker — with no active relationship, picks the most recently invited pending one", () => {
  const older = { id: "c1", status: "pending", invitedAt: new Date("2026-01-01") };
  const newer = { id: "c2", status: "pending", invitedAt: new Date("2026-02-01") };
  assert.equal(pickLinkedCaretaker([older, newer]), newer);
});

test("pickLinkedCaretaker — null for an empty list", () => {
  assert.equal(pickLinkedCaretaker([]), null);
});

test("hasActiveElsewhere — true when another linked relationship is active (Issue 9 one-farm rule)", () => {
  assert.equal(hasActiveElsewhere([{ status: "active" }]), true);
  assert.equal(hasActiveElsewhere([{ status: "pending" }, { status: "active" }]), true);
});

test("hasActiveElsewhere — false when every other relationship is pending or declined", () => {
  assert.equal(hasActiveElsewhere([]), false);
  assert.equal(hasActiveElsewhere([{ status: "pending" }]), false);
  assert.equal(hasActiveElsewhere([{ status: "declined" }, { status: "pending" }]), false);
});

test("isActiveOnAnotherFarm — true when an active doc exists on a different farm (Issue 9, invite-time)", () => {
  assert.equal(
    isActiveOnAnotherFarm([{ status: "active", farmId: "farm-2" }], "farm-1"),
    true
  );
  assert.equal(
    isActiveOnAnotherFarm(
      [{ status: "pending", farmId: "farm-1" }, { status: "active", farmId: "farm-2" }],
      "farm-1"
    ),
    true
  );
});

test("isActiveOnAnotherFarm — false when the only active doc is on the SAME farm being invited to", () => {
  assert.equal(isActiveOnAnotherFarm([{ status: "active", farmId: "farm-1" }], "farm-1"), false);
});

test("isActiveOnAnotherFarm — false when no candidate is active anywhere", () => {
  assert.equal(isActiveOnAnotherFarm([], "farm-1"), false);
  assert.equal(isActiveOnAnotherFarm([{ status: "pending", farmId: "farm-2" }], "farm-1"), false);
  assert.equal(isActiveOnAnotherFarm([{ status: "declined", farmId: "farm-2" }], "farm-1"), false);
});

test("buildCaretakerInvitationNotification — shape carries farmName/ownerName, no sow/task/breeding/assessment refs", () => {
  const result = buildCaretakerInvitationNotification("Green Valley Farm", "Juan Dela Cruz");
  assert.deepEqual(result, {
    type: "farmInvitation",
    sowId: null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: { farmName: "Green Valley Farm", ownerName: "Juan Dela Cruz" },
  });
});

test("buildCaretakerInvitationNotification — missing farmName/ownerName fall back to empty strings, never throws", () => {
  const result = buildCaretakerInvitationNotification(null, undefined);
  assert.deepEqual(result.data, { farmName: "", ownerName: "" });
});

test("buildCaretakerNotification — leaveRequestDeclined payload shape; null for other types", () => {
  assert.deepEqual(buildCaretakerNotification("leaveRequestDeclined"), {
    type: "leaveRequestDeclined",
    sowId: null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: {},
  });
  assert.equal(buildCaretakerNotification("farmInvitation"), null);
});

test("buildRemovedFromFarmNotification — shape carries farmName/reason, defaults reason to removedByOwner", () => {
  assert.deepEqual(buildRemovedFromFarmNotification("Green Valley Farm", "leaveApproved"), {
    type: "removedFromFarm",
    sowId: null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: { farmName: "Green Valley Farm", reason: "leaveApproved" },
  });
  assert.deepEqual(buildRemovedFromFarmNotification(null, undefined).data, {
    farmName: "",
    reason: "removedByOwner",
  });
});

// ── Handler-level (PostgreSQL) behavior ──────────────────────────────────

test("inviteCaretaker — 400 on an invalid email", async () => {
  const res = makeRes();
  await inviteCaretaker({ ...REQ, body: { email: "not-an-email" } }, res);
  assert.equal(res.statusCode, 400);
});

test("inviteCaretaker — 409 when the person is already active on another farm", async () => {
  queuePool([{ rows: [{ status: "active", farm_id: "farm-2" }] }]);
  const res = makeRes();
  await inviteCaretaker({ ...REQ, body: { email: "maria@farm.com" } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.reason, "active-elsewhere");
});

test("inviteCaretaker — 409 duplicate invitation already exists on this farm", async () => {
  queuePool([{ rows: [] }, { rows: [{ ...CARETAKER_ROW, status: "pending" }] }]);
  const res = makeRes();
  await inviteCaretaker({ ...REQ, body: { email: "maria@farm.com" } }, res);
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /already exists/);
});

test("inviteCaretaker — 201 creates a new pending invitation and notifies the Caretaker", async () => {
  const calls = queuePool([
    { rows: [] },
    { rows: [] },
    { rows: [CARETAKER_ROW] },
    { rows: [{ farm_name: "Green Valley" }] },
    {}, // notifyCaretakerOfInvitation's INSERT INTO notifications
  ]);
  const res = makeRes();

  await inviteCaretaker({ ...REQ, body: { email: "maria@farm.com" }, userProfile: { displayName: "Kurt" } }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.caretaker.email, "maria@farm.com");
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "farmInvitation"); // type
  assert.equal(JSON.parse(notifyCall.params[7]).farmName, "Green Valley"); // data
});

test("inviteCaretaker — resets a previously-declined invitation in place (Issue 8)", async () => {
  queuePool([
    { rows: [] },
    { rows: [{ ...CARETAKER_ROW, status: "declined" }] },
    { rows: [{ ...CARETAKER_ROW, status: "pending" }] },
    { rows: [{ farm_name: "Green Valley" }] },
  ]);
  const res = makeRes();

  await inviteCaretaker({ ...REQ, body: { email: "maria@farm.com" } }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.caretaker.status, "pending");
});

test("resendInvitation — 404 when not found / wrong farm", async () => {
  queuePool([{ rows: [{ ...CARETAKER_ROW, farm_id: "farm-2" }] }]);
  const res = makeRes();
  await resendInvitation({ params: { id: "c1" }, ...REQ }, res);
  assert.equal(res.statusCode, 404);
});

test("resendInvitation — 409 when the invitation is no longer pending", async () => {
  queuePool([{ rows: [{ ...CARETAKER_ROW, status: "active" }] }]);
  const res = makeRes();
  await resendInvitation({ params: { id: "c1" }, ...REQ }, res);
  assert.equal(res.statusCode, 409);
});

test("resendInvitation — 200 bumps invitedAt and re-fires the farmInvitation notification", async () => {
  const calls = queuePool([
    { rows: [CARETAKER_ROW] },
    { rows: [{ ...CARETAKER_ROW, invited_at: new Date("2026-02-01T00:00:00.000Z") }] },
    { rows: [{ farm_name: "Sow2Track Farm" }] }, // farm name lookup
    {}, // notifyCaretakerOfInvitation's INSERT INTO notifications
  ]);
  const res = makeRes();
  await resendInvitation({ params: { id: "c1" }, ...REQ, userProfile: { displayName: "Kurt" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretaker.invitedAt, "2026-02-01T00:00:00.000Z");
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a re-fired farmInvitation notification");
  assert.equal(notifyCall.params[0], "farmInvitation"); // type
  assert.equal(notifyCall.params[2], "c1"); // caretaker_id
});

test("removeCaretaker — 404 when not found / wrong farm", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await removeCaretaker({ params: { id: "c1" }, ...REQ }, res);
  assert.equal(res.statusCode, 404);
});

test("removeCaretaker — unassigns sows and tasks, then deletes, all in one transaction", async () => {
  queuePool([{ rows: [CARETAKER_ROW] }]);
  const calls = queueTransaction([{}, {}, {}, {}, {}]);
  const res = makeRes();

  await removeCaretaker({ params: { id: "c1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls[0].sql, "BEGIN");
  assert.ok(calls.some((c) => /UPDATE sows SET assigned_to = NULL/.test(c.sql)));
  assert.ok(calls.some((c) => /UPDATE tasks SET assigned_to = NULL/.test(c.sql)));
  assert.ok(calls.some((c) => /DELETE FROM caretakers/.test(c.sql)));
  assert.equal(calls[calls.length - 1].sql, "COMMIT");
});

test("removeCaretaker — no notification when the caretaker never linked an account (caretaker_uid null)", async () => {
  const calls = queuePool([{ rows: [CARETAKER_ROW] }]);
  queueTransaction([{}, {}, {}, {}, {}]);
  const res = makeRes();

  await removeCaretaker({ params: { id: "c1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((c) => /INSERT INTO notifications/.test(c.sql)), false);
});

test("removeCaretaker — direct removal notifies the linked Caretaker with reason removedByOwner", async () => {
  const linked = { ...CARETAKER_ROW, caretaker_uid: "caretaker-uid-1", leave_request_status: null };
  const calls = queuePool([
    { rows: [linked] },
    { rows: [{ farm_name: "Green Valley Farm" }] }, // farm name lookup, AFTER the transaction
    {}, // notifyRemovedCaretaker's INSERT INTO notifications
  ]);
  queueTransaction([{}, {}, {}, {}, {}]);
  const res = makeRes();

  await removeCaretaker({ params: { id: "c1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  // caretaker_id is a literal NULL in the SQL text (not a $-parameter), since
  // the row no longer exists by the time this fires — so it never occupies a
  // params slot at all.
  assert.match(notifyCall.sql, /caretaker_id, recipient_uid[\s\S]*VALUES\s*\(\$1, \$2, NULL, \$3/);
  assert.equal(notifyCall.params[0], "removedFromFarm"); // type
  assert.equal(notifyCall.params[2], "caretaker-uid-1"); // recipient_uid
  assert.deepEqual(JSON.parse(notifyCall.params[7]), { farmName: "Green Valley Farm", reason: "removedByOwner" });
});

test("removeCaretaker — approving a pending leave request notifies with reason leaveApproved", async () => {
  const linked = { ...CARETAKER_ROW, caretaker_uid: "caretaker-uid-1", leave_request_status: "pending" };
  const calls = queuePool([
    { rows: [linked] },
    { rows: [{ farm_name: "Green Valley Farm" }] },
    {},
  ]);
  queueTransaction([{}, {}, {}, {}, {}]);
  const res = makeRes();

  await removeCaretaker({ params: { id: "c1" }, ...REQ }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall);
  assert.deepEqual(JSON.parse(notifyCall.params[7]), { farmName: "Green Valley Farm", reason: "leaveApproved" });
});

test("removeCaretaker — rolls back and returns 500 if the transaction fails", async () => {
  queuePool([{ rows: [CARETAKER_ROW] }]);
  const calls = queueTransaction([{}, {}, new Error("db error")]);
  const res = makeRes();

  await removeCaretaker({ params: { id: "c1" }, ...REQ }, res);

  assert.equal(res.statusCode, 500);
  assert.equal(calls[calls.length - 1].sql, "ROLLBACK");
});

test("declineLeaveRequest — 409 when there is no pending leave request", async () => {
  queuePool([{ rows: [CARETAKER_ROW] }]);
  const res = makeRes();
  await declineLeaveRequest({ params: { id: "c1" }, ...REQ }, res);
  assert.equal(res.statusCode, 409);
});

test("declineLeaveRequest — 200 clears the pending request and notifies the Caretaker", async () => {
  const calls = queuePool([
    { rows: [{ ...CARETAKER_ROW, leave_request_status: "pending", leave_request_at: new Date() }] },
    { rows: [{ ...CARETAKER_ROW, leave_request_status: null }] },
    {}, // notifyCaretaker's INSERT INTO notifications
  ]);
  const res = makeRes();
  await declineLeaveRequest({ params: { id: "c1" }, ...REQ }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretaker.leaveRequest, null);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "leaveRequestDeclined"); // type
  assert.equal(notifyCall.params[2], "c1"); // caretaker_id
});

test("getMyCaretakerRecord — 404 when nothing is linked and no email to match", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await getMyCaretakerRecord({ user: { uid: "caretaker-uid" }, userProfile: {} }, res);
  assert.equal(res.statusCode, 404);
});

test("getMyCaretakerRecord — links an unlinked invitation found by the caller's email", async () => {
  queuePool([
    { rows: [] },
    { rows: [CARETAKER_ROW] },
    { rows: [{ ...CARETAKER_ROW, caretaker_uid: "caretaker-uid" }] },
    { rows: [{ display_name: "Maria", email: "maria@farm.com" }] }, // serializeCaretaker's users lookup
    { rows: [{ display_name: "Kurt", email: "owner@farm.com" }] }, // serializeCaretakerForSelf's owner lookup
    { rows: [] }, // farm_name lookup
  ]);
  const res = makeRes();

  await getMyCaretakerRecord(
    { user: { uid: "caretaker-uid" }, userProfile: { email: "maria@farm.com" } },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretaker.id, "c1");
});

test("acceptInvitation — 409 when already active on another farm (Issue 9)", async () => {
  queuePool([{ rows: [{ ...CARETAKER_ROW, status: "pending" }] }, { rows: [{ status: "active" }] }]);
  const res = makeRes();
  await acceptInvitation({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 409);
});

test("acceptInvitation — 200 activates and notifies the Owner", async () => {
  const calls = queuePool([
    { rows: [{ ...CARETAKER_ROW, status: "pending" }] },
    { rows: [] },
    { rows: [{ ...CARETAKER_ROW, status: "active" }] },
    {}, // notifyOwner's INSERT INTO notifications
    { rows: [{ display_name: "Kurt", email: "owner@farm.com" }] }, // serializeCaretakerForSelf's owner lookup
    { rows: [] }, // serializeCaretakerForSelf's farm_name lookup
  ]);
  const res = makeRes();

  await acceptInvitation({ user: { uid: "caretaker-uid" }, userProfile: { displayName: "Maria" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretaker.status, "active");
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "caretakerJoined"); // type
});

test("acceptInvitationById — 409 when the invitation is no longer pending", async () => {
  queuePool([
    { rows: [{ ...CARETAKER_ROW, status: "declined", caretaker_uid: "caretaker-uid" }] },
  ]);
  const res = makeRes();
  await acceptInvitationById({ params: { id: "c1" }, user: { uid: "caretaker-uid" }, userProfile: {} }, res);
  assert.equal(res.statusCode, 409);
});

test("declineInvitation — 200 declines and notifies the Owner", async () => {
  const calls = queuePool([
    { rows: [{ ...CARETAKER_ROW, status: "pending" }] },
    { rows: [{ ...CARETAKER_ROW, status: "declined" }] },
    {}, // notifyOwner's INSERT INTO notifications
    { rows: [{ display_name: "Kurt", email: "owner@farm.com" }] }, // serializeCaretakerForSelf's owner lookup
    { rows: [] }, // serializeCaretakerForSelf's farm_name lookup
  ]);
  const res = makeRes();

  await declineInvitation({ user: { uid: "caretaker-uid" }, userProfile: { displayName: "Maria" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretaker.status, "declined");
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.equal(notifyCall.params[0], "invitationDeclined"); // type
});

test("requestLeaveFarm — 404 when no relationship exists", async () => {
  queuePool([{ rows: [] }]);
  const res = makeRes();
  await requestLeaveFarm({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 404);
});

test("requestLeaveFarm — 409 when not currently active", async () => {
  queuePool([{ rows: [{ ...CARETAKER_ROW, status: "pending" }] }]);
  const res = makeRes();
  await requestLeaveFarm({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 409);
});

test("requestLeaveFarm — 200 sets the pending request and notifies the Owner with sow/task counts", async () => {
  const calls = queuePool([
    { rows: [{ ...CARETAKER_ROW, status: "active" }] },
    { rows: [{ ...CARETAKER_ROW, status: "active", leave_request_status: "pending", leave_request_at: new Date() }] },
    { rows: [{ count: 3 }] },
    { rows: [{ count: 2 }] },
    {}, // notifyOwner's INSERT INTO notifications
    { rows: [{ display_name: "Kurt", email: "owner@farm.com" }] }, // serializeCaretakerForSelf's owner lookup
    { rows: [] }, // serializeCaretakerForSelf's farm_name lookup
  ]);
  const res = makeRes();

  await requestLeaveFarm({ user: { uid: "caretaker-uid" }, userProfile: { displayName: "Maria" } }, res);

  assert.equal(res.statusCode, 200);
  const notifyCall = calls.find((c) => /INSERT INTO notifications/.test(c.sql));
  assert.ok(notifyCall, "expected a notification INSERT");
  assert.deepEqual(JSON.parse(notifyCall.params[7]), {
    caretakerName: "Maria",
    assignedSowCount: 3,
    activeTaskCount: 2,
  });
});

test("cancelLeaveRequest — 409 when there is no pending request", async () => {
  queuePool([{ rows: [CARETAKER_ROW] }]);
  const res = makeRes();
  await cancelLeaveRequest({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 409);
});

test("cancelLeaveRequest — 200 clears the request", async () => {
  queuePool([
    { rows: [{ ...CARETAKER_ROW, leave_request_status: "pending" }] },
    { rows: [{ ...CARETAKER_ROW, leave_request_status: null }] },
    { rows: [{ display_name: "Kurt", email: "owner@farm.com" }] }, // serializeCaretakerForSelf's owner lookup
    { rows: [] }, // farm_name lookup
  ]);
  const res = makeRes();
  await cancelLeaveRequest({ user: { uid: "caretaker-uid" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretaker.leaveRequest, null);
});

test("listCaretakers — 500 on a PostgreSQL error", async () => {
  queuePool([new Error("connection lost")]);
  const res = makeRes();
  await listCaretakers({ farmId: "farm-1" }, res);
  assert.equal(res.statusCode, 500);
});

test("listCaretakers — 200 includes canRecordFarrowing and assignedSows per caretaker", async () => {
  queuePool([
    { rows: [{ ...CARETAKER_ROW, status: "active", can_record_farrowing: true }] },
    { rows: [{ id: "s1", tag_id: "S-001", assigned_to: "c1" }] },
  ]);
  const res = makeRes();

  await listCaretakers(REQ, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretakers[0].canRecordFarrowing, true);
  assert.deepEqual(res.body.caretakers[0].assignedSows, [{ id: "s1", tagId: "S-001" }]);
});

test("listCaretakers — a caretaker with no assigned sows gets an empty assignedSows array and canRecordFarrowing: false by default", async () => {
  queuePool([
    { rows: [{ ...CARETAKER_ROW, status: "active", can_record_farrowing: false }] },
    { rows: [] },
  ]);
  const res = makeRes();

  await listCaretakers(REQ, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretakers[0].canRecordFarrowing, false);
  assert.deepEqual(res.body.caretakers[0].assignedSows, []);
});

// ── setFarrowingPermission ───────────────────────────────────────────────
// Caretaker-role access to this Owner-only route is already blocked by this
// router's own requireRole(["Owner"]) gate (caretakerRoutes.js) — a Caretaker
// account can never reach this controller function at all, so there is no
// "Caretaker grants their own permission" code path to unit-test here; that
// guarantee is the same role-middleware mechanism every other Owner-only
// route in this app already relies on.

test("setFarrowingPermission — 400 when canRecordFarrowing is not a boolean", async () => {
  const res = makeRes();
  await setFarrowingPermission({ ...REQ, params: { id: "c1" }, body: {} }, res);
  assert.equal(res.statusCode, 400);
});

test("setFarrowingPermission — 404 when the caretaker doesn't belong to this farm", async () => {
  queuePool([{ rows: [{ ...CARETAKER_ROW, farm_id: "farm-2" }] }]);
  const res = makeRes();
  await setFarrowingPermission({ ...REQ, params: { id: "c1" }, body: { canRecordFarrowing: true } }, res);
  assert.equal(res.statusCode, 404);
});

test("setFarrowingPermission — 200 grants the permission", async () => {
  queuePool([
    { rows: [{ ...CARETAKER_ROW, status: "active", can_record_farrowing: false }] },
    { rows: [{ ...CARETAKER_ROW, status: "active", can_record_farrowing: true }] },
  ]);
  const res = makeRes();
  await setFarrowingPermission({ ...REQ, params: { id: "c1" }, body: { canRecordFarrowing: true } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretaker.canRecordFarrowing, true);
});

test("setFarrowingPermission — 200 revokes the permission", async () => {
  queuePool([
    { rows: [{ ...CARETAKER_ROW, status: "active", can_record_farrowing: true }] },
    { rows: [{ ...CARETAKER_ROW, status: "active", can_record_farrowing: false }] },
  ]);
  const res = makeRes();
  await setFarrowingPermission({ ...REQ, params: { id: "c1" }, body: { canRecordFarrowing: false } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.caretaker.canRecordFarrowing, false);
});

test("setFarrowingPermission — the permission is read fresh from the UPDATE's own RETURNING row, not an input echo", async () => {
  const calls = queuePool([
    { rows: [{ ...CARETAKER_ROW, status: "active", can_record_farrowing: false }] },
    { rows: [{ ...CARETAKER_ROW, status: "active", can_record_farrowing: true }] },
  ]);
  const res = makeRes();
  await setFarrowingPermission({ ...REQ, params: { id: "c1" }, body: { canRecordFarrowing: true } }, res);
  const updateCall = calls.find((c) => /UPDATE caretakers SET can_record_farrowing/.test(c.sql));
  assert.ok(updateCall, "expected an UPDATE caretakers SET can_record_farrowing query");
  assert.deepEqual(updateCall.params, [true, "c1"]);
});
