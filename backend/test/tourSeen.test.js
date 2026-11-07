// The guided tour's "seen" flag: profile read + POST /api/users/me/tour-seen.
const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const { getMyProfile, markTourSeen, tourSeenValue } = require("../src/controllers/userController");

function queue(responses) {
  let i = 0;
  const calls = [];
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    return responses[i++];
  };
  return calls;
}
function res() {
  return {
    statusCode: 200, body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test("tourSeenValue: null = not seen, a date = seen, a missing column = seen", () => {
  assert.equal(tourSeenValue({ tour_seen_web: null }, "tour_seen_web"), null);
  assert.equal(tourSeenValue({ tour_seen_web: new Date("2026-11-09T00:00:00Z") }, "tour_seen_web"), "2026-11-09T00:00:00.000Z");
  assert.equal(tourSeenValue({}, "tour_seen_web"), "seen");
});

test("the profile tells the apps whether each tour was seen", async () => {
  queue([{ rows: [{ uid: "u1", role: "Owner", tour_seen_web: null, tour_seen_phone: new Date("2026-11-09T00:00:00Z") }] }]);
  const r = res();
  await getMyProfile({ user: { uid: "u1" } }, r);
  assert.deepEqual(r.body.user.tourSeen, { web: null, phone: "2026-11-09T00:00:00.000Z" });
});

test("marking the tour seen keeps the first time and only its own platform", async () => {
  const calls = queue([{ rowCount: 1 }]);
  const r = res();
  await markTourSeen({ user: { uid: "u1" }, body: { platform: "phone" } }, r);
  assert.equal(r.statusCode, 200);
  assert.match(calls[0].sql, /SET tour_seen_phone = COALESCE\(tour_seen_phone, now\(\)\)/);
  assert.deepEqual(calls[0].params, ["u1"]);
});

test("an unknown platform is refused", async () => {
  const calls = queue([]);
  const r = res();
  await markTourSeen({ user: { uid: "u1" }, body: { platform: "tv" } }, r);
  assert.equal(r.statusCode, 400);
  assert.equal(calls.length, 0);
});
