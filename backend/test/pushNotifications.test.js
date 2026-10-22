const test = require("node:test");
const assert = require("node:assert/strict");

const { pushTextFor } = require("../src/utils/pushText");
const { recipientOf, hiddenFromList, dataOf, isCaretakerUpdate, mutedByOwner } = require("../src/utils/pushSender");

test("pop-up text: the same title and message as the 🔔 list, in the person's language", () => {
  assert.deepEqual(
    pushTextFor({
      type: "taskNoteAdded",
      data: { caretakerName: "Ana", taskTitle: "Clean pen 3", note: "Only 2 of 3 pens cleaned" },
    }),
    { title: "Note on farm task", body: 'Ana added a note to "Clean pen 3": Only 2 of 3 pens cleaned' }
  );
  const heat = pushTextFor({ type: "heatCheckDue", data: { sowNumber: "115 YEANR", from: "2026-11-01", to: "2026-11-07" } });
  assert.match(heat.body, /115 YEANR/);
  assert.match(heat.body, /Nov 1/);
  // The same title style as the lists ("New farm task"); Filipino.
  const assigned = pushTextFor({ type: "taskAssigned", data: { taskTitle: "Clean pen 3" } }, { lang: "tl" });
  assert.equal(assigned.title, "Bagong gawain sa bukid");
  assert.match(assigned.body, /Clean pen 3/);
});

test("who gets it: the Owner, a caretaker by their id, or a direct recipient", () => {
  const uids = new Map([["c1", "caretaker-uid"]]);
  assert.deepEqual(recipientOf({ owner_id: "owner-uid" }, uids), { uid: "owner-uid", forCaretaker: false });
  assert.deepEqual(recipientOf({ caretaker_id: "c1" }, uids), { uid: "caretaker-uid", forCaretaker: true });
  assert.deepEqual(recipientOf({ recipient_uid: "x" }, uids), { uid: "x", forCaretaker: true });
  assert.equal(recipientOf({ caretaker_id: "gone" }, uids), null);
});

test("no pop-up for a reminder the 🔔 list hides (a task that is someone else's)", () => {
  const assignees = new Map([["t1", "c1"], ["t2", null]]);
  const owner = { uid: "o", forCaretaker: false };
  const caretaker = { uid: "u", forCaretaker: true };
  assert.equal(hiddenFromList({ type: "taskReminder", task_id: "t1" }, owner, assignees), true);
  assert.equal(hiddenFromList({ type: "taskReminder", task_id: "t2" }, owner, assignees), false);
  assert.equal(hiddenFromList({ type: "taskOverdue", task_id: "t1", caretaker_id: "c2" }, caretaker, assignees), true);
  assert.equal(hiddenFromList({ type: "taskOverdue", task_id: "t1", caretaker_id: "c1" }, caretaker, assignees), false);
  assert.equal(hiddenFromList({ type: "taskCompleted", task_id: "t1" }, owner, assignees), false);
});

test("the data the app needs to open the right screen — strings only", () => {
  assert.deepEqual(dataOf({ id: "n1", type: "taskAssigned", task_id: "t1", sow_id: null }), {
    notificationId: "n1",
    type: "taskAssigned",
    taskId: "t1",
  });
});

test("Caretaker updates off: no pop-up for what a caretaker did — the Owner's reminders still pop up", () => {
  const owner = { uid: "o", forCaretaker: false };
  const caretaker = { uid: "c", forCaretaker: true };
  const done = { type: "taskCompleted", data: { caretakerName: "Juan", taskTitle: "Clean pen" } };
  const leave = { type: "caretakerLeaveRequested", data: { caretakerName: "Juan" } };
  const reminder = { type: "farrowingReminder", data: { sowNumber: "S-1", days: 3 } };
  const byOwner = { type: "careRecorded", data: { caretakerName: "Juan", byOwner: true } };

  assert.equal(isCaretakerUpdate(done, owner), true);
  assert.equal(isCaretakerUpdate(leave, owner), true);
  assert.equal(isCaretakerUpdate(reminder, owner), false);
  assert.equal(isCaretakerUpdate(byOwner, owner), false);
  assert.equal(isCaretakerUpdate(done, caretaker), false);

  const off = { caretakerActivity: false };
  assert.equal(mutedByOwner(done, owner, off), true);
  assert.equal(mutedByOwner(leave, owner, off), true);
  assert.equal(mutedByOwner(reminder, owner, off), false);
  // On (or never set): everything pops up as before.
  assert.equal(mutedByOwner(done, owner, { caretakerActivity: true }), false);
  assert.equal(mutedByOwner(done, owner, {}), false);
  assert.equal(mutedByOwner(done, owner, undefined), false);
});
