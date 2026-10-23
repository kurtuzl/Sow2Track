// The phone's own reminders: the same rules as the 🔔 reminders, looked
// ahead — each with its moment (Philippine time) and the event key the
// server's pop-up carries, so the phone never shows one twice.

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  planTask,
  planFarrowing,
  planHeatChecks,
  planCare,
  finish,
  reminderSig,
} = require("../src/controllers/upcomingRemindersController");
const { messageOf } = require("../src/utils/pushSender");

const SETTINGS = {
  taskReminders: true,
  farrowingReminders: true,
  heatCheckReminders: true,
  heatCheckReminderHour: 6,
  farrowingPrepDays: 7,
  taskReminderMinutes: 15,
};
const ph = (date, hhmm) => Date.parse(`${date}T${hhmm}:00+08:00`);
const keys = { reminder: "taskReminder_t1", overdue: "taskOverdue_t1" };

test("a timed task: 15 minutes before, and overdue an hour after", () => {
  const now = ph("2026-10-23", "08:00");
  const task = { title: "Feed sows", dueDate: "2026-10-23", dueTime: "23:00" };
  const out = planTask(task, SETTINGS, now, keys);
  assert.deepEqual(
    out.map((r) => [r.eventKey, r.at]),
    [
      ["taskReminder_t1", ph("2026-10-23", "22:45")],
      ["taskOverdue_t1", ph("2026-10-24", "00:00")],
    ]
  );
  assert.equal(out[0].notification.data.days, 0);
});

test("an untimed task: the morning of its day, overdue the next morning", () => {
  const now = ph("2026-10-22", "12:00");
  const out = planTask({ title: "Clean pens", dueDate: "2026-10-23", dueTime: null }, SETTINGS, now, keys);
  assert.deepEqual(
    out.map((r) => r.at),
    [ph("2026-10-23", "05:45"), ph("2026-10-24", "06:00")]
  );
});

test("only what's still ahead; reminders off or no key → nothing", () => {
  const task = { title: "Feed", dueDate: "2026-10-23", dueTime: "07:00" };
  const now = ph("2026-10-23", "07:30");
  assert.deepEqual(planTask(task, SETTINGS, now, keys).map((r) => r.eventKey), ["taskOverdue_t1"]);
  assert.deepEqual(planTask(task, { ...SETTINGS, taskReminders: false }, ph("2026-10-22", "07:00"), keys), []);
  assert.deepEqual(
    planTask(task, SETTINGS, ph("2026-10-22", "07:00"), { reminder: null, overdue: "taskOverdue_t1" }).map((r) => r.eventKey),
    ["taskOverdue_t1"]
  );
});

test("farrowing: soon (7 days before), today and late — each on its first morning", () => {
  const breeding = { sowNumber: "S-12", expectedFarrowingDate: "2026-10-26" };
  const today = "2026-10-19";
  const now = ph(today, "05:00");
  const out = planFarrowing(breeding, "b1", SETTINGS, today, now, (s) => `farrowingReminder_b1${s}`);
  assert.deepEqual(
    out.map((r) => [r.eventKey, r.at, r.notification.data.days]),
    [
      ["farrowingReminder_b1", ph("2026-10-19", "06:00"), 7],
      ["farrowingReminder_b1_today", ph("2026-10-26", "06:00"), 0],
    ]
  );
});

test("farrowing: one that already started before today isn't planned again", () => {
  const breeding = { sowNumber: "S-12", expectedFarrowingDate: "2026-10-25" };
  const today = "2026-10-23";
  const out = planFarrowing(breeding, "b1", SETTINGS, today, ph(today, "03:00"), (s) => `f${s}`);
  assert.deepEqual(out.map((r) => r.eventKey), ["f_today", "f_late"]);
});

test("heat checks: Day 18 and its last day, on the chosen hour", () => {
  const row = { id: "b2", sow_id: "s2", sow_number: "S-2", breeding_date: "2026-10-01", checks: [] };
  const today = "2026-10-18"; // Day 17
  const out = planHeatChecks(row, { ...SETTINGS, heatCheckReminderHour: 7 }, today, ph(today, "09:00"));
  assert.deepEqual(
    out.map((r) => [r.eventKey, r.at]),
    [
      ["heatCheckDue:b2:2026-10-01", ph("2026-10-19", "07:00")],
      ["heatCheckLastDay:1:b2:2026-10-01", ph("2026-10-25", "07:00")],
    ]
  );
});

test("care: due on its morning, overdue the next morning", () => {
  const plan = { id: "v1", name: "Iron shot", category: "vaccine", sowNumber: "S-3", scheduledDate: "2026-10-24" };
  const out = planCare(plan, SETTINGS, ph("2026-10-23", "10:00"), (type) => `${type}_v1`);
  assert.deepEqual(
    out.map((r) => [r.eventKey, r.at]),
    [
      ["careDue_v1", ph("2026-10-24", "06:00")],
      ["careOverdue_v1", ph("2026-10-25", "06:00")],
    ]
  );
});

test("the reply: in order, with the pop-up text as it will read then", () => {
  const now = ph("2026-10-23", "08:00");
  const items = [
    ...planTask({ title: "Feed sows", dueDate: "2026-10-23", dueTime: "23:00" }, SETTINGS, now, keys),
    ...planCare({ id: "v1", name: "Iron shot", sowNumber: "S-3", scheduledDate: "2026-11-30" }, SETTINGS, now, (t) => `${t}_v1`),
  ];
  const reply = finish(items, now, "en");
  assert.deepEqual(reply.map((r) => r.eventKey), ["taskReminder_t1", "taskOverdue_t1"]); // care is past the 7 days
  assert.equal(reply[0].at, new Date(ph("2026-10-23", "22:45")).toISOString());
  assert.equal(reply[0].sig, "2026-10-23|23:00");
  assert.ok(reply[0].body.includes("Feed sows"));
});

test("the server's pop-up for a planned kind is data only, with the same key and sig", () => {
  const row = {
    id: "n1",
    event_key: "taskReminder_t1",
    type: "taskReminder",
    task_id: "t1",
    data: { taskTitle: "Feed", dueDate: "2026-10-23", dueTime: "23:00" },
  };
  const message = messageOf(row, { title: "Task coming up", body: "Feed" });
  assert.equal(message.notification, undefined);
  assert.equal(message.data.local, "1");
  assert.equal(message.data.eventKey, "taskReminder_t1");
  assert.equal(message.data.sig, reminderSig(row.data));
  // Anything else still pops up as before.
  const other = messageOf({ id: "n2", type: "sowAttention", data: {} }, { title: "t", body: "b" });
  assert.deepEqual(other.notification, { title: "t", body: "b" });
});

test("an Owner with several farms: each pop-up names its farm", () => {
  const { withFarmName, farmLabelOf } = require("../src/utils/pushSender");
  assert.equal(withFarmName("Farrowing today", "Green Valley Farm"), "Green Valley Farm · Farrowing today");
  assert.equal(withFarmName("Farrowing today", null), "Farrowing today");

  const farms = new Map([
    ["two", [{ id: "f1", name: "Green Valley Farm" }, { id: "f2", name: "Hilltop" }]],
    ["one", [{ id: "f9", name: "Only Farm" }]],
  ]);
  assert.equal(farmLabelOf({ farm_id: "f2" }, { uid: "two", forCaretaker: false }, farms), "Hilltop");
  assert.equal(farmLabelOf({ farm_id: "f9" }, { uid: "one", forCaretaker: false }, farms), null); // one farm: no name
  assert.equal(farmLabelOf({ farm_id: "f1" }, { uid: "two", forCaretaker: true }, farms), null); // caretakers: one farm

  // The phone's own reminders carry the same title and their farm.
  const now = ph("2026-10-23", "08:00");
  const items = planTask({ title: "Feed", dueDate: "2026-10-23", dueTime: "23:00" }, SETTINGS, now, keys).map((i) => ({
    ...i,
    farmId: "f2",
    farmName: "Hilltop",
  }));
  const [first] = finish(items, now, "en");
  assert.ok(first.title.startsWith("Hilltop · "));
  assert.equal(first.farmId, "f2");
});
