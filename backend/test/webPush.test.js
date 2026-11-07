// Web pop-ups: each notification's icon is the 🔔 list's own (the same icon
// and colour as Web), and a browser gets a data-only message its service
// worker shows — phones keep theirs.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { webIconOf, webIconUrl } = require("../src/utils/webPushIcon");
const { webMessageOf, messageOf } = require("../src/utils/pushSender");

test("each kind gets the bell's icon and colour", () => {
  const icon = (type, data = {}) => webIconOf({ type, data });
  assert.equal(icon("farrowingReminder"), "SowHeadIcon-sow");
  assert.equal(icon("farrowingRecorded"), "SowWithPigletIcon-litter");
  assert.equal(icon("sowAttention"), "HealthIcon-health");
  assert.equal(icon("heatCheckDue"), "ClipboardCheck-heat");
  assert.equal(icon("caretakerLeaveRequested"), "LogOut-people");
  assert.equal(icon("breedingUnsuccessfulByCaretaker"), "HeartCrack-sow");
  // Care: vaccine / medicine / practice; pen cleaned / moved.
  assert.equal(icon("careDue", { category: "vaccine" }), "Syringe-care");
  assert.equal(icon("careOverdue", { category: "medication" }), "Pill-care");
  assert.equal(icon("careUpdatedByCaretaker", { action: "cleaned" }), "Droplets-care");
  assert.equal(icon("careUpdatedByCaretaker", { action: "moved" }), "Fence-care");
  // Tasks: their kind.
  assert.equal(icon("taskReminder", { taskCategory: "general" }), "ClipboardList-farm");
  assert.equal(icon("taskOverdue", { taskAction: "heat_check" }), "ClipboardCheck-heat");
  assert.equal(icon("taskCompleted", { taskAction: "health_assessment" }), "HealthIcon-health");
  assert.equal(icon("taskCreated", { taskAction: "vaccination_record", careCategory: "practice" }), "Hand-care");
  assert.equal(icon("somethingNew"), "Bell-people");
});

test("every icon it names is a real picture on the website", () => {
  const types = [
    ["farrowingReminder"], ["farrowingRecorded"], ["sowAttention"], ["heatCheckDue"], ["caretakerJoined"],
    ["invitationDeclined"], ["caretakerAccountDeleted"], ["caretakerLeaveRequested"], ["breedingUnsuccessfulByCaretaker"],
    ["careDue", { category: "vaccine" }], ["careDue", { category: "medication" }], ["careDue", { category: "practice" }],
    ["careUpdatedByCaretaker", { action: "cleaned" }], ["careUpdatedByCaretaker", { action: "moved" }],
    ["taskReminder", {}], ["somethingNew"],
  ];
  for (const [type, data] of types) {
    const file = path.join(__dirname, "..", "..", "web", "public", webIconUrl({ type, data }));
    assert.ok(fs.existsSync(file), `${type}: ${file}`);
  }
});

test("a browser gets data only (its service worker shows it); a phone keeps its message", () => {
  const row = { id: "n1", type: "farrowingReminder", sow_id: "s1", farm_id: "f1", data: { sowNumber: "Luna", days: 3 } };
  const web = webMessageOf(row, { title: "Farrowing reminder", body: "Luna is expected to farrow in 3 days." });
  assert.equal(web.notification, undefined);
  assert.deepEqual(web.data, {
    notificationId: "n1",
    type: "farrowingReminder",
    farmId: "f1",
    sowId: "s1",
    title: "Farrowing reminder",
    body: "Luna is expected to farrow in 3 days.",
    icon: "/push-icons/SowHeadIcon-sow.png",
  });
  assert.equal(web.webpush.headers.Urgency, "high");
  // The phone's message is unchanged (a reminder the phone plans: data only, local).
  assert.equal(messageOf(row, { title: "t", body: "b" }).data.local, "1");
});
