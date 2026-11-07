// userController (PostgreSQL) behavior tests. Same stubbing approach as
// farmController.test.js: the shared pool's .query() is reassigned to a
// response queue consumed in call order. No real database connection is
// made, and no Firestore mock is needed — this controller is pure
// PostgreSQL now.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  createUserProfile,
  getMyProfile,
  updateMyProfile,
  normalizeTaskReminderMinutes
} = require("../src/controllers/userController");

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
    }
  };
}

const USER_ROW = {
  uid: "owner-1",
  email: "owner@example.com",
  display_name: "Kurt",
  role: "Owner",
  farm_id: "farm-1",
  migrated_farm_id: "farm-1",
  pending_farm_name: null,
  language: "en",
  notification_settings: {
    farrowingReminders: true,
    taskReminders: true,
    sowAttentionAlerts: true,
    caretakerActivity: true,
    heatCheckReminders: true,
    heatCheckReminderHour: 6,
    farrowingPrepDays: 7,
    taskReminderDays: 1,
    taskReminderMinutes: 15
  },
  created_at: new Date("2026-01-01T00:00:00.000Z"),
  updated_at: new Date("2026-01-01T00:00:00.000Z")
};

// ── normalizeTaskReminderMinutes ────────────────────────────────────────

test("normalizeTaskReminderMinutes — maps the removed 1440 option to the new default (15)", () => {
  assert.equal(normalizeTaskReminderMinutes(1440), 15);
});

test("normalizeTaskReminderMinutes — leaves every other value untouched", () => {
  assert.equal(normalizeTaskReminderMinutes(15), 15);
  assert.equal(normalizeTaskReminderMinutes(30), 30);
  assert.equal(normalizeTaskReminderMinutes(0), 0);
  assert.equal(normalizeTaskReminderMinutes(undefined), undefined);
});

// ── createUserProfile ────────────────────────────────────────────────────

test("createUserProfile — 400 when email/displayName/role is missing", async () => {
  const res = makeRes();
  await createUserProfile({ user: { uid: "u1" }, body: { email: "a@b.com" } }, res);
  assert.equal(res.statusCode, 400);
});

test("createUserProfile — 400 on an invalid role", async () => {
  const res = makeRes();
  await createUserProfile(
    { user: { uid: "u1" }, body: { email: "a@b.com", displayName: "A", role: "Hacker" } },
    res
  );
  assert.equal(res.statusCode, 400);
});

test("createUserProfile — 201 and upserts by uid, with pending_farm_name null for a non-Owner", async () => {
  const calls = queueResponses([{}]);
  const res = makeRes();

  await createUserProfile(
    { user: { uid: "u1" }, body: { email: "a@b.com", displayName: "A", role: "Caretaker" } },
    res
  );

  assert.equal(res.statusCode, 201);
  assert.match(calls[0].sql, /INSERT INTO users/);
  assert.match(calls[0].sql, /ON CONFLICT \(uid\) DO UPDATE/);
  assert.deepEqual(calls[0].params, ["u1", "a@b.com", "A", "Caretaker", null]);
});

test("createUserProfile — stores a trimmed pendingFarmName only for an Owner", async () => {
  const calls = queueResponses([{}]);
  const res = makeRes();

  await createUserProfile(
    {
      user: { uid: "u1" },
      body: { email: "a@b.com", displayName: "A", role: "Owner", farmName: "  Kurt's Farm  " }
    },
    res
  );

  assert.equal(res.statusCode, 201);
  assert.equal(calls[0].params[4], "Kurt's Farm");
});

test("createUserProfile — ignores farmName for a non-Owner role", async () => {
  const calls = queueResponses([{}]);
  const res = makeRes();

  await createUserProfile(
    {
      user: { uid: "u1" },
      body: { email: "a@b.com", displayName: "A", role: "Caretaker", farmName: "Should be ignored" }
    },
    res
  );

  assert.equal(calls[0].params[4], null);
});

test("createUserProfile — 500 on a database error", async () => {
  queueResponses([new Error("connection refused")]);
  const res = makeRes();

  await createUserProfile(
    { user: { uid: "u1" }, body: { email: "a@b.com", displayName: "A", role: "Owner" } },
    res
  );

  assert.equal(res.statusCode, 500);
});

// ── getMyProfile ─────────────────────────────────────────────────────────

test("getMyProfile — 404 when no profile row exists", async () => {
  queueResponses([{ rows: [] }]);
  const res = makeRes();

  await getMyProfile({ user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 404);
});

test("getMyProfile — 200 with the mapped profile shape (no farmId field)", async () => {
  queueResponses([{ rows: [USER_ROW] }]);
  const res = makeRes();

  await getMyProfile({ user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.user, {
    uid: "owner-1",
    email: "owner@example.com",
    displayName: "Kurt",
    role: "Owner",
    language: "en",
    phone: null,
    recoveryEmail: null,
    // This row has no tour columns (migration not run): counts as seen.
    tourSeen: { web: "seen", phone: "seen" },
    notificationSettings: USER_ROW.notification_settings
  });
  assert.equal("farmId" in res.body.user, false);
});

test("getMyProfile — fills in defaults missing from an older stored notificationSettings object", async () => {
  queueResponses([{ rows: [{ ...USER_ROW, notification_settings: { farrowingReminders: false } }] }]);
  const res = makeRes();

  await getMyProfile({ user: { uid: "owner-1" } }, res);

  assert.equal(res.body.user.notificationSettings.farrowingReminders, false);
  assert.equal(res.body.user.notificationSettings.taskReminders, true); // default filled in
  assert.equal(res.body.user.notificationSettings.taskReminderMinutes, 15); // default filled in
});

test("getMyProfile — normalizes a stored legacy 1440 taskReminderMinutes to 15", async () => {
  queueResponses([
    { rows: [{ ...USER_ROW, notification_settings: { taskReminderMinutes: 1440 } }] }
  ]);
  const res = makeRes();

  await getMyProfile({ user: { uid: "owner-1" } }, res);

  assert.equal(res.body.user.notificationSettings.taskReminderMinutes, 15);
});

test("getMyProfile — 500 on a database error", async () => {
  queueResponses([new Error("connection refused")]);
  const res = makeRes();

  await getMyProfile({ user: { uid: "owner-1" } }, res);

  assert.equal(res.statusCode, 500);
});

// ── updateMyProfile ──────────────────────────────────────────────────────

test("updateMyProfile — 400 when no field is provided", async () => {
  const res = makeRes();
  await updateMyProfile({ user: { uid: "owner-1" }, body: {} }, res);
  assert.equal(res.statusCode, 400);
});

test("updateMyProfile — 400 when farmId is an empty string", async () => {
  const res = makeRes();
  await updateMyProfile({ user: { uid: "owner-1" }, body: { farmId: "  " } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateMyProfile — 404 when the farm doesn't belong to the caller", async () => {
  queueResponses([{ rows: [{ owner_id: "owner-2", status: "active" }] }]);
  const res = makeRes();

  await updateMyProfile({ user: { uid: "owner-1" }, body: { farmId: "farm-1" } }, res);

  assert.equal(res.statusCode, 404);
});

test("updateMyProfile — 409 when the farm is archived", async () => {
  queueResponses([{ rows: [{ owner_id: "owner-1", status: "archived" }] }]);
  const res = makeRes();

  await updateMyProfile({ user: { uid: "owner-1" }, body: { farmId: "farm-1" } }, res);

  assert.equal(res.statusCode, 409);
});

test("updateMyProfile — 200 switches the selected farm", async () => {
  const calls = queueResponses([{ rows: [{ owner_id: "owner-1", status: "active" }] }, {}]);
  const res = makeRes();

  await updateMyProfile({ user: { uid: "owner-1" }, body: { farmId: "farm-1" } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.farmId, "farm-1");
  assert.match(calls[1].sql, /UPDATE users SET updated_at = now\(\), farm_id = \$1/);
  assert.deepEqual(calls[1].params, ["farm-1", "owner-1"]);
});

test("updateMyProfile — 400 when displayName is set to an empty string", async () => {
  const res = makeRes();
  await updateMyProfile({ user: { uid: "owner-1" }, body: { displayName: "   " } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateMyProfile — 400 when email is set to an empty string", async () => {
  const res = makeRes();
  await updateMyProfile({ user: { uid: "owner-1" }, body: { email: "" } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateMyProfile — 400 on an invalid language", async () => {
  const res = makeRes();
  await updateMyProfile({ user: { uid: "owner-1" }, body: { language: "fr" } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateMyProfile — 400 when notificationSettings is not an object", async () => {
  const res = makeRes();
  await updateMyProfile({ user: { uid: "owner-1" }, body: { notificationSettings: "nope" } }, res);
  assert.equal(res.statusCode, 400);
});

test("updateMyProfile — 200 updates displayName/email/language/notificationSettings together", async () => {
  const calls = queueResponses([{}]);
  const res = makeRes();

  await updateMyProfile(
    {
      user: { uid: "owner-1" },
      body: {
        displayName: "  New Name  ",
        email: "new@example.com",
        language: "tl",
        notificationSettings: { farrowingReminders: false }
      }
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    success: true,
    farmId: undefined,
    displayName: "New Name",
    email: "new@example.com",
    language: "tl",
    notificationSettings: { farrowingReminders: false }
  });
  assert.match(calls[0].sql, /display_name = \$1/);
  assert.match(calls[0].sql, /email = \$2/);
  assert.match(calls[0].sql, /language = \$3/);
  assert.match(calls[0].sql, /notification_settings = \$4/);
  assert.deepEqual(calls[0].params, [
    "New Name",
    "new@example.com",
    "tl",
    JSON.stringify({ farrowingReminders: false }),
    "owner-1"
  ]);
});

test("updateMyProfile — 500 on a database error", async () => {
  queueResponses([new Error("connection refused")]);
  const res = makeRes();

  await updateMyProfile({ user: { uid: "owner-1" }, body: { displayName: "A" } }, res);

  assert.equal(res.statusCode, 500);
});

test("normalizePhone — phone numbers as people type them; anything else is refused", () => {
  const { normalizePhone } = require("../src/controllers/userController");
  assert.equal(normalizePhone("0917 123 4567"), "0917 123 4567");
  assert.equal(normalizePhone("+63 917-123-4567"), "+63 917-123-4567");
  assert.equal(normalizePhone("  0917   1234567 "), "0917 1234567");
  assert.equal(normalizePhone(""), ""); // clears it
  assert.equal(normalizePhone("call me"), null);
  assert.equal(normalizePhone("12"), null);
});
