// Health assessment photos: lists send only how many there are (photos are
// base64 text, the heaviest part of a row); one assessment's photos load
// when it's viewed.

const test = require("node:test");
const assert = require("node:assert/strict");

const { pool } = require("../src/config/postgres");
const {
  listAssessments,
  getAssessmentPhotos,
  getMyAssessmentPhotos,
} = require("../src/controllers/healthAssessmentController");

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
const ROW = { id: "a1", farm_id: "farm-1", owner_id: "owner-1", sow_id: "s1", risk_level: "low", assessment_date: "2026-10-13" };

test("the list asks for the photo count, not the photos, and sends photoCount", async () => {
  const calls = stubDb([[/FROM health_assessments WHERE farm_id/, { rows: [{ ...ROW, photo_count: 3 }] }]]);
  const res = makeRes();
  await listAssessments({ farmId: "farm-1" }, res);
  assert.match(calls[0].sql, /cardinality\(photos\) AS photo_count/);
  assert.doesNotMatch(calls[0].sql, /action_taken_at, photos,/);
  assert.deepEqual(res.body.assessments[0].photos, []);
  assert.equal(res.body.assessments[0].photoCount, 3);
});

test("GET /:id/photos: the Owner's farm only", async () => {
  stubDb([[/WHERE id = \$1/, { rows: [{ ...ROW, photos: ["data:image/jpeg;base64,AAA"] }] }]]);
  let res = makeRes();
  await getAssessmentPhotos({ params: { id: "a1" }, farmId: "farm-1", user: { uid: "owner-1" } }, res);
  assert.deepEqual(res.body.photos, ["data:image/jpeg;base64,AAA"]);
  res = makeRes();
  await getAssessmentPhotos({ params: { id: "a1" }, farmId: "farm-2", user: { uid: "owner-1" } }, res);
  assert.equal(res.statusCode, 404);
});

test("GET /mine/:id/photos: any sow of the caretaker's farm (not another farm's)", async () => {
  const caretaker = [/FROM caretakers WHERE caretaker_uid/, { rows: [{ id: "c1", farm_id: "farm-1", status: "active" }] }];
  const row = [/FROM health_assessments WHERE id = \$1/, { rows: [{ ...ROW, photos: ["p1"] }] }];
  stubDb([caretaker, row, [/SELECT farm_id, archived FROM sows/, { rows: [{ farm_id: "farm-1", archived: false }] }]]);
  let res = makeRes();
  await getMyAssessmentPhotos({ params: { id: "a1" }, user: { uid: "ct-1" } }, res);
  assert.deepEqual(res.body.photos, ["p1"]);
  stubDb([caretaker, row, [/SELECT farm_id, archived FROM sows/, { rows: [{ farm_id: "farm-2", archived: false }] }]]);
  res = makeRes();
  await getMyAssessmentPhotos({ params: { id: "a1" }, user: { uid: "ct-1" } }, res);
  assert.equal(res.statusCode, 404);
});
