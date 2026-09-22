const { db } = require("../config/firebase");

const tasksCollection = () => db.collection("tasks");
const sowsCollection = () => db.collection("sows");
const caretakersCollection = () => db.collection("caretakers");
const notificationsCollection = () => db.collection("notifications");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const CATEGORIES = [
  "general",
  "feeding",
  "cleaning",
  "health-monitoring",
  "farrowing",
  "assisted-farrowing",
];

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

// A document belongs to the request's active farm.
const inFarm = (data, req) =>
  data && data.farmId === req.farmId && data.ownerId === req.user.uid;

// Shape returned to clients — matches the Task type used by the Sow2Track Web
// UI (web/src/lib/types.ts).
const serializeTask = (doc) => {
  const data = doc.data();
  return {
    id: doc.id,
    title: data.title || "",
    description: data.description || "",
    category: data.category || "general",
    sowId: data.sowId ?? null,
    dueDate: data.dueDate,
    dueTime: data.dueTime || "09:00",
    completed: Boolean(data.completed),
    completedAt: data.completedAt ?? null,
    // Additive Phase 5 fields — set only by the Caretaker self-service
    // complete action below; Owner's own completeTask leaves them null.
    completionNotes: data.completionNotes ?? null,
    completedBy: data.completedBy ?? null,
    farmId: data.farmId ?? null,
    ownerId: data.ownerId,
    assignedTo: data.assignedTo ?? null,
    createdAt: toISO(data.createdAt),
  };
};

// Confirm a sowId belongs to the same farm before attaching it to a task.
const assertSowInFarm = async (sowId, req) => {
  const snap = await sowsCollection().doc(sowId).get();
  return snap.exists && inFarm(snap.data(), req);
};

// Confirm a caretaker relationship (by its `caretakers` doc id) belongs to
// the same farm before assigning a task to it. The id is stable from the
// moment of invitation — assignment does not require the Caretaker-side
// accept flow (a later, deferred phase) to have happened yet.
const assertCaretakerInFarm = async (caretakerId, req) => {
  const snap = await caretakersCollection().doc(caretakerId).get();
  return snap.exists && inFarm(snap.data(), req);
};

// Resolves the CALLER's own caretaker relationship from their verified
// Firebase uid — never from a client-supplied id, and never via `resolveFarm`
// (Owner-only, doesn't run before the `/mine` routes). Only an "active"
// relationship counts; pending/declined resolve to null. Duplicated per the
// existing per-controller convention (see sowController.js/
// healthAssessmentController.js's identical helper).
const findMyActiveCaretaker = async (req) => {
  const snap = await caretakersCollection()
    .where("caretakerUid", "==", req.user.uid)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return doc.data().status === "active" ? doc : null;
};

// Pure: true when a task is visible to `caretakerId` — directly assigned to
// them, or tied to a sow of theirs (`sowIsMine`, resolved by the caller: a
// Set membership check for the bulk list, a single sow lookup for the
// complete/reopen actions). Matches the Figma `Tasks.tsx` filter exactly.
// This one predicate backs both `filterMyTasks` (below) and
// `resolveMyVisibleTask`, so the same security-relevant rule that decides
// what a Caretaker can *see* also decides what they can *complete/reopen* —
// and is unit-testable without a Firestore connection.
const isTaskVisibleToCaretaker = (taskData, caretakerId, sowIsMine) =>
  Boolean(taskData) &&
  (taskData.assignedTo === caretakerId || (Boolean(taskData.sowId) && sowIsMine));

// Pure: tasks already scoped to one farm, filtered to only those visible to
// `caretakerId` via `isTaskVisibleToCaretaker` (`assignedSowIds` is the set
// of sow ids assigned to this caretaker). Extracted so `GET /api/tasks/mine`'s
// filtering is unit-testable without a Firestore connection.
const filterMyTasks = (taskDocsData, caretakerId, assignedSowIds) =>
  taskDocsData.filter((t) =>
    isTaskVisibleToCaretaker(t, caretakerId, Boolean(t.sowId) && assignedSowIds.has(t.sowId))
  );

// Resolves the caller's active caretaker relationship and verifies a single
// task both belongs to their farm and is visible to them under the same rule
// `filterMyTasks`/`GET /api/tasks/mine` use. Returns `{ caretaker, ref, data }`
// on success or `null` otherwise (caller should respond 404) — used by the
// Caretaker complete/reopen actions so a Caretaker can never act on an
// arbitrary task by guessing its id.
const resolveMyVisibleTask = async (req, taskId) => {
  const caretaker = await findMyActiveCaretaker(req);
  if (!caretaker) return null;

  const ref = tasksCollection().doc(taskId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const data = snap.data();
  if (data.farmId !== caretaker.data().farmId) return null;

  let sowIsMine = false;
  if (data.sowId) {
    const sowSnap = await sowsCollection().doc(data.sowId).get();
    sowIsMine = sowSnap.exists && sowSnap.data().assignedTo === caretaker.id;
  }

  if (!isTaskVisibleToCaretaker(data, caretaker.id, sowIsMine)) return null;
  return { caretaker, ref, data };
};

// GET /api/tasks — every task in the request's active farm, sorted by due
// date/time (nearest first). A single equality filter needs no composite index.
const listTasks = async (req, res) => {
  try {
    const snapshot = await tasksCollection()
      .where("farmId", "==", req.farmId)
      .get();

    const tasks = snapshot.docs
      .map(serializeTask)
      .sort((a, b) =>
        `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`)
      );

    res.json({ success: true, tasks });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load tasks." });
  }
};

// POST /api/tasks — create a task in the active farm.
const createTask = async (req, res) => {
  try {
    const body = req.body || {};
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const dueDate = body.dueDate;

    if (!title) {
      return res.status(400).json({ success: false, message: "title is required." });
    }
    if (!dueDate || !DATE_RE.test(dueDate)) {
      return res.status(400).json({
        success: false,
        message: "dueDate must be in YYYY-MM-DD format.",
      });
    }

    const category =
      typeof body.category === "string" && CATEGORIES.includes(body.category)
        ? body.category
        : "general";

    const dueTime =
      typeof body.dueTime === "string" && TIME_RE.test(body.dueTime)
        ? body.dueTime
        : "09:00";

    let sowId = null;
    if (body.sowId) {
      const owned = await assertSowInFarm(body.sowId, req);
      if (!owned) {
        return res.status(400).json({ success: false, message: "Sow not found." });
      }
      sowId = body.sowId;
    }

    let assignedTo = null;
    if (body.assignedTo) {
      const owned = await assertCaretakerInFarm(body.assignedTo, req);
      if (!owned) {
        return res.status(400).json({ success: false, message: "Caretaker not found." });
      }
      assignedTo = body.assignedTo;
    }

    const now = new Date();
    const docRef = await tasksCollection().add({
      title,
      description: typeof body.description === "string" ? body.description.trim() : "",
      category,
      sowId,
      dueDate,
      dueTime,
      completed: false,
      completedAt: null,
      farmId: req.farmId,
      ownerId: req.user.uid,
      assignedTo,
      createdAt: now,
      updatedAt: now,
    });

    const saved = await docRef.get();
    res.status(201).json({ success: true, task: serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create task." });
  }
};

// PATCH /api/tasks/:id — edit fields. Farm-scoped.
const updateTask = async (req, res) => {
  try {
    const ref = tasksCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    const body = req.body || {};
    const updates = { updatedAt: new Date() };

    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (!title) {
        return res.status(400).json({ success: false, message: "title cannot be empty." });
      }
      updates.title = title;
    }
    if (typeof body.description === "string") {
      updates.description = body.description.trim();
    }
    if (body.category !== undefined) {
      if (!CATEGORIES.includes(body.category)) {
        return res.status(400).json({ success: false, message: "Invalid category." });
      }
      updates.category = body.category;
    }
    if (body.dueDate !== undefined) {
      if (!DATE_RE.test(body.dueDate)) {
        return res.status(400).json({
          success: false,
          message: "dueDate must be in YYYY-MM-DD format.",
        });
      }
      updates.dueDate = body.dueDate;
    }
    if (body.dueTime !== undefined) {
      if (!TIME_RE.test(body.dueTime)) {
        return res.status(400).json({
          success: false,
          message: "dueTime must be in HH:mm format.",
        });
      }
      updates.dueTime = body.dueTime;
    }
    if (body.sowId !== undefined) {
      if (body.sowId === null || body.sowId === "") {
        updates.sowId = null;
      } else {
        const owned = await assertSowInFarm(body.sowId, req);
        if (!owned) {
          return res.status(400).json({ success: false, message: "Sow not found." });
        }
        updates.sowId = body.sowId;
      }
    }
    if (body.assignedTo !== undefined) {
      if (body.assignedTo === null || body.assignedTo === "") {
        updates.assignedTo = null;
      } else {
        const owned = await assertCaretakerInFarm(body.assignedTo, req);
        if (!owned) {
          return res.status(400).json({ success: false, message: "Caretaker not found." });
        }
        updates.assignedTo = body.assignedTo;
      }
    }

    await ref.update(updates);
    const saved = await ref.get();
    res.json({ success: true, task: serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update task." });
  }
};

// POST /api/tasks/:id/complete — mark a task done. Farm-scoped.
const completeTask = async (req, res) => {
  try {
    const ref = tasksCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    await ref.update({
      completed: true,
      completedAt: new Date().toISOString().split("T")[0],
      updatedAt: new Date(),
    });

    const saved = await ref.get();
    res.json({ success: true, task: serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to complete task." });
  }
};

// POST /api/tasks/:id/reopen — mark a completed task incomplete again. Farm-scoped.
const reopenTask = async (req, res) => {
  try {
    const ref = tasksCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    await ref.update({
      completed: false,
      completedAt: null,
      updatedAt: new Date(),
    });

    const saved = await ref.get();
    res.json({ success: true, task: serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to reopen task." });
  }
};

// DELETE /api/tasks/:id — hard delete. Farm-scoped.
const deleteTask = async (req, res) => {
  try {
    const ref = tasksCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    await ref.delete();
    res.json({ success: true, message: "Task deleted successfully." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete task." });
  }
};

// GET /api/tasks/mine — Phase 5. The signed-in Caretaker's own visible tasks:
// directly assigned to them, or tied to one of their assigned sows. Never
// exposes the farm-wide Owner task list — only tasks passing `filterMyTasks`
// are ever serialized back.
const getMyTasks = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }
    const farmId = caretaker.data().farmId;
    const caretakerId = caretaker.id;

    const sowsSnap = await sowsCollection().where("farmId", "==", farmId).get();
    const assignedSowIds = new Set(
      sowsSnap.docs
        .filter((doc) => doc.data().assignedTo === caretakerId)
        .map((doc) => doc.id)
    );

    const tasksSnap = await tasksCollection().where("farmId", "==", farmId).get();
    const plain = tasksSnap.docs.map((doc) => ({
      id: doc.id,
      assignedTo: doc.data().assignedTo,
      sowId: doc.data().sowId,
    }));
    const myIds = new Set(
      filterMyTasks(plain, caretakerId, assignedSowIds).map((t) => t.id)
    );

    const tasks = tasksSnap.docs
      .filter((doc) => myIds.has(doc.id))
      .map(serializeTask)
      .sort((a, b) =>
        `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`)
      );

    res.json({ success: true, tasks });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load tasks." });
  }
};

// ── Phase 11 — Owner-notify-on-Caretaker-action ─────────────────────────────
// One-shot action-event notification for the Owner, written inline at the
// moment the caretaker's own task-completion commits — the inverse of the
// Caretaker-as-recipient notifications in notificationController.js. Not
// idempotent by design (no eventKey-as-doc-id dedup): completing a task is a
// one-shot event, and a legitimately reopened-then-completed-again task
// should notify again. `ownerId`/`farmId` always come from the already-
// resolved caretaker record — never a client-supplied value. Duplicated
// (rather than imported) per this project's per-controller convention — see
// caretakerController.js's identical-shaped helper.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a completed task. Exported for tests. */
const buildOwnerNotification = (type, fields) => {
  if (type !== "taskCompleted") return null;
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: null,
    taskId: fields.taskId ?? null,
    healthAssessmentId: null,
    data: { caretakerName: fields.caretakerName || "", taskTitle: fields.taskTitle || "" },
  };
};

const notifyOwner = async (ownerId, farmId, type, fields) => {
  const notification = buildOwnerNotification(type, fields);
  if (!notification) return;
  await notificationsCollection().add({
    ownerId,
    farmId,
    ...notification,
    read: false,
    readAt: null,
    createdAt: new Date(),
  });
};

const actingCaretakerName = (req) =>
  req.userProfile?.displayName || req.userProfile?.email || "Caretaker";

// POST /api/tasks/mine/:id/complete — Phase 5. The signed-in Caretaker
// completes one of their own visible tasks, with optional completion notes.
// `completedBy` is always the caller's own verified uid — never accepted
// from the client.
const completeMyTask = async (req, res) => {
  try {
    const resolved = await resolveMyVisibleTask(req, req.params.id);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    const { caretaker, ref, data } = resolved;
    const body = req.body || {};
    const notes =
      typeof body.completionNotes === "string" ? body.completionNotes.trim() : "";

    await ref.update({
      completed: true,
      completedAt: new Date().toISOString().split("T")[0],
      completionNotes: notes || null,
      completedBy: req.user.uid,
      updatedAt: new Date(),
    });

    // Phase 11 — notify the Owner. Never blocks the caretaker's own complete
    // response if it fails.
    try {
      await notifyOwner(caretaker.data().ownerId, caretaker.data().farmId, "taskCompleted", {
        caretakerName: actingCaretakerName(req),
        taskTitle: data.title,
        sowId: data.sowId ?? null,
        taskId: req.params.id,
      });
    } catch (notifyError) {
      console.error(notifyError);
    }

    const saved = await ref.get();
    res.json({ success: true, task: serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to complete task." });
  }
};

// POST /api/tasks/mine/:id/reopen — Phase 5. The signed-in Caretaker
// un-completes one of their own visible tasks, matching the Figma direct-
// toggle behavior. Same visibility check as complete — a Caretaker can never
// reopen an arbitrary task by guessing its id.
const reopenMyTask = async (req, res) => {
  try {
    const resolved = await resolveMyVisibleTask(req, req.params.id);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    const { ref } = resolved;

    await ref.update({
      completed: false,
      completedAt: null,
      completionNotes: null,
      completedBy: null,
      updatedAt: new Date(),
    });

    const saved = await ref.get();
    res.json({ success: true, task: serializeTask(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to reopen task." });
  }
};

module.exports = {
  listTasks,
  createTask,
  updateTask,
  completeTask,
  reopenTask,
  deleteTask,
  getMyTasks,
  completeMyTask,
  reopenMyTask,
  // exported for unit tests (pure functions / no Firestore call)
  filterMyTasks,
  isTaskVisibleToCaretaker,
  buildOwnerNotification,
};
