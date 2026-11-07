// Push pop-up dates use the person's language: "Nob 14" in Tagalog (as the app).
const test = require("node:test");
const assert = require("node:assert/strict");
const { pushTextFor } = require("../src/utils/pushText");

const row = {
  type: "heatCheckDue",
  data: { sowNumber: "Luna", from: "2026-11-14", to: "2026-11-20" },
  created_at: "2026-11-10T00:00:00.000Z",
};
const now = Date.parse("2026-11-10T02:00:00.000Z");

test("English pop-up: English months", () => {
  const { body } = pushTextFor(row, { lang: "en", now });
  assert.match(body, /Nov 14/);
  assert.match(body, /Nov 20/);
});

test("Tagalog pop-up: Tagalog months", () => {
  const { body } = pushTextFor(row, { lang: "tl", now });
  assert.match(body, /Nob 14/);
  assert.match(body, /Nob 20/);
  assert.doesNotMatch(body, /Nov/);
});
