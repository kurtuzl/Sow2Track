const { logFirestoreError } = require("../utils/logFirestoreError");
const { db } = require("../config/firebase");

const tasksCollection = () => db.collection("tasks");
const sowsCollection = () => db.collection("sows");
const caretakersCollection = () => db.collection("caretakers");
const notificationsCollection = () => db.collection("notifications");
const usersCollection = () => db.collection("users");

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

// Pure: decides WHOSE identity to resolve for "Completed by" — never
// `assignedTo`. `completedBy` is always the caller's own verified uid at the
// moment they completed it (set only by completeMyTask); Owner's own
// completeTask leaves it null. So a null `completedBy` on a completed task
// means the Owner completed it via their own route, and the Owner's identity
// is `ownerId` (also always a verified uid, never client-supplied). An
// assignee is not proof of who actually completed the task — deliberately
// not consulted here. Returns null for a not-yet-completed task. Exported
// for unit testing without a Firestore connection.
const resolveCompletedByIdentity = (data) => {
  if (!data || !data.completed) return null;
  if (data.completedBy) return { uid: data.completedBy, role: "caretaker" };
  return { uid: data.ownerId, role: "owner" };
};

// Pure: whether `callerUid` is allowed to reopen this task — only the actual
// completer (resolveCompletedByIdentity, never a proxy via assignedTo/role)
// may reopen it. A not-yet-completed task has no completer to check against
// and is treated as reopenable (a harmless no-op either way, matching the
// pre-existing behavior for that case). Shared by both reopenTask (Owner
// route) and reopenMyTask (Caretaker route) below. Exported for unit testing
// without a Firestore connection.
const canReopenTask = (taskData, callerUid) => {
  const completedBy = resolveCompletedByIdentity(taskData);
  return !completedBy || completedBy.uid === callerUid;
};

// Resolves a Firebase uid to a display name via `users/{uid}` — the same
// source `serializeCaretaker`/`serializeCaretakerForSelf` already use for
// `.name`/`.ownerName` (caretakerController.js). `cache` is a plain Map the
// caller shares across one request/list so the same uid (e.g. the farm's
// Owner, repeated across many completed tasks) is only ever read once.
const resolveUserName = async (uid, cache) => {
  if (!uid) return null;
  if (cache.has(uid)) return cache.get(uid);
  const snap = await usersCollection().doc(uid).get();
  const name = snap.exists ? snap.data().displayName || snap.data().email || null : null;
  cache.set(uid, name);
  return name;
};

// Shape returned to clients — matches the Task type used by the Sow2Track Web
// UI (web/src/lib/types.ts). `nameCache` is an optional Map shared by the
// caller across a whole list response (see listTasks/getMyTasks) to avoid a
// repeat `users/{uid}` read per task for the same completer/owner.
const serializeTask = async (doc, nameCache = new Map()) => {
  const data = doc.data();
  const completed = Boolean(data.completed);
  const identity = resolveCompletedByIdentity(data);
  const completedByName = identity ? await resolveUserName(identity.uid, nameCache) : null;

  return {
    id: doc.id,
    title: data.title || "",
    description: data.description || "",
    category: data.category || "general",
    sowId: data.sowId ?? null,
    dueDate: data.dueDate,
    dueTime: data.dueTime || "09:00",
    completed,
    completedAt: data.completedAt ?? null,
    // Additive Phase 5 fields — set only by the Caretaker self-service
    // complete action below; Owner's own completeTask leaves them null.
    completionNotes: data.completionNotes ?? null,
    completedBy: data.completedBy ?? null,
    // Resolved server-side from the actual completer's own uid (`completedBy`,
    // or `ownerId` when null) — never a proxy via `assignedTo`. `null` when
    // the account behind that uid can't be resolved (e.g. deleted); clients
    // should fall back to a generic "Completed by Owner/Caretaker" label
    // keyed off `completedByRole` rather than guessing a name.
    completedByName,
    completedByRole: identity?.role ?? null,
    // Set only by the Caretaker self-service create action (createMyTask);
    // null for every task created via the Owner's own createTask, which
    // still works exactly as before.
    createdBy: data.createdBy ?? null,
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

// Pure: true when a caretaker relationship's own doc data belongs to the
// request's farm AND is active. Issue 11 — task assignment is one of the
// things a merely-invited (pending) or no-longer-a-caretaker (declined)
// relationship must never be allowed to receive, even though its id already
// exists from the moment of invitation. Exported for unit tests.
const isCaretakerAssignable = (data, req) =>
  Boolean(data) && inFarm(data, req) && data.status === "active";

// Confirm a caretaker relationship (by its `caretakers` doc id) belongs to
// the same farm AND is active before assigning a task to it.
const assertCaretakerInFarm = async (caretakerId, req) => {
  const snap = await caretakersCollection().doc(caretakerId).get();
  return snap.exists && isCaretakerAssignable(snap.data(), req);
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

// Pure: whether a task belongs in the OWNER's own Tasks list at all — this
// applies identically across the Active/Missing/Completed tabs (those are a
// client-side split of whatever this function lets through). An unassigned
// task is always an Owner task, independent of completion status or who
// completed it (an Owner-created, unassigned task that happens to get
// completed by a Caretaker via the sow-tie visibility rule stays an Owner
// task either way). A Caretaker-assigned task (Owner-assigned or the
// Caretaker's own self-created one — `createMyTask` always sets `assignedTo`
// to the caretaker's own id) belongs to the Caretaker's workflow
// (`getMyTasks`/`isTaskVisibleToCaretaker`) and stays excluded here UNLESS
// the OWNER is the one who actually completed it (`resolveCompletedByIdentity`
// resolves to role "owner") — in that one case it also surfaces in the
// Owner's own Completed tab (never Active/Missing, since it's only reachable
// here while `completed` is true), dual-listed alongside its permanent place
// in Caretaker Management (`isCaretakerManagementTask`, unaffected by this
// change). Reopening clears `completed`/`completedBy` and this predicate
// re-evaluates false immediately, exactly as before reopening. Exported for
// unit testing without a Firestore connection.
const isOwnerTask = (taskData) => {
  if (!taskData) return false;
  if (!taskData.assignedTo) return true;
  const completedBy = resolveCompletedByIdentity(taskData);
  return Boolean(completedBy) && completedBy.role === "owner";
};

// GET /api/tasks — every task in the request's active farm that is NOT
// assigned to a Caretaker, sorted by due date/time (nearest first). A single
// equality filter needs no composite index.
const listTasks = async (req, res) => {
  try {
    const snapshot = await tasksCollection()
      .where("farmId", "==", req.farmId)
      .get();

    const nameCache = new Map();
    const tasks = (
      await Promise.all(
        snapshot.docs
          .filter((doc) => isOwnerTask(doc.data()))
          .map((doc) => serializeTask(doc, nameCache))
      )
    ).sort((a, b) => `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`));

    res.json({ success: true, tasks });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to load tasks." });
  }
};

// Pure: the exact complement of `isOwnerTask` — a task assigned to a
// Caretaker, whether the Owner assigned it or the Caretaker created it for
// themselves. Independent of completion status AND of `completedBy`: an
// Owner-completed Caretaker-assigned task is still a Caretaker-management
// task (the Owner Tasks page owns none of these, regardless of who completed
// them). Exported for unit testing without a Firestore connection.
const isCaretakerManagementTask = (taskData) => Boolean(taskData) && Boolean(taskData.assignedTo);

// GET /api/tasks/caretaker-management — every task in the request's active
// farm that IS assigned to a Caretaker (Owner-assigned or Caretaker
// self-created), sorted by due date/time. A separate, Owner-only, farm-scoped
// endpoint so the Owner Caretaker Management page (workload counts + "View
// Full Details" history) has its own complete data source, independent of the
// Owner Tasks page's `isOwnerTask` scoping — neither list ever needs to
// exclude anything the other one includes. Reuses `serializeTask`, so
// `completedBy`/`completedByName`/`completedByRole` are resolved exactly as
// everywhere else (never a proxy via `assignedTo`).
const listCaretakerManagementTasks = async (req, res) => {
  try {
    const snapshot = await tasksCollection()
      .where("farmId", "==", req.farmId)
      .get();

    const nameCache = new Map();
    const tasks = (
      await Promise.all(
        snapshot.docs
          .filter((doc) => isCaretakerManagementTask(doc.data()))
          .map((doc) => serializeTask(doc, nameCache))
      )
    ).sort((a, b) => `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`));

    res.json({ success: true, tasks });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to load caretaker tasks." });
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
      createdBy: req.user.uid,
      createdAt: now,
      updatedAt: now,
    });

    // Notify the newly assigned Caretaker, if any. Never blocks the Owner's
    // own create response if it fails.
    if (assignedTo) {
      try {
        await notifyCaretaker(assignedTo, req.farmId, "taskAssigned", {
          taskId: docRef.id,
          taskTitle: title,
          sowId,
        });
      } catch (notifyError) {
        logFirestoreError(notifyError);
      }
    }

    const saved = await docRef.get();
    res.status(201).json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    logFirestoreError(error);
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

    const previousAssignedTo = snap.data().assignedTo ?? null;
    await ref.update(updates);

    // Notify the newly assigned Caretaker only on an actual assignment
    // change (new assignment or reassignment to someone else) — never on an
    // unrelated edit, and never twice for the same assignment. Otherwise, if
    // the task stays assigned to the same Caretaker and some other field
    // actually changed (title/description/date/time/category/sow), notify
    // that Caretaker of the edit instead (Requirement 17) — a task that was
    // never assigned, or is being unassigned by this same update, has no one
    // to tell. Never blocks the Owner's own update response if either fails.
    const finalAssignedTo =
      updates.assignedTo !== undefined ? updates.assignedTo : previousAssignedTo;
    if (shouldNotifyAssignment(previousAssignedTo, updates.assignedTo)) {
      try {
        await notifyCaretaker(updates.assignedTo, req.farmId, "taskAssigned", {
          taskId: req.params.id,
          taskTitle: updates.title ?? snap.data().title,
          sowId: updates.sowId !== undefined ? updates.sowId : snap.data().sowId ?? null,
        });
      } catch (notifyError) {
        logFirestoreError(notifyError);
      }
    } else if (
      finalAssignedTo &&
      Object.keys(updates).some((key) => key !== "updatedAt" && key !== "assignedTo")
    ) {
      try {
        await notifyCaretaker(finalAssignedTo, req.farmId, "taskEditedByOwner", {
          taskId: req.params.id,
          taskTitle: updates.title ?? snap.data().title,
          sowId: updates.sowId !== undefined ? updates.sowId : snap.data().sowId ?? null,
        });
      } catch (notifyError) {
        logFirestoreError(notifyError);
      }
    }

    const saved = await ref.get();
    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to update task." });
  }
};

// POST /api/tasks/:id/complete — mark a task done. Farm-scoped. Leaves
// `completedBy` null (resolveCompletedByIdentity then resolves the Owner as
// completer via `ownerId`) — see that helper's own comment.
const completeTask = async (req, res) => {
  try {
    const ref = tasksCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    const data = snap.data();

    await ref.update({
      completed: true,
      completedAt: new Date().toISOString().split("T")[0],
      updatedAt: new Date(),
    });

    // The inverse of completeMyTask's notifyOwner call below — only fires
    // when the Owner completes a task that is actually assigned to a
    // Caretaker (their own unassigned tasks have no one to notify). Never
    // blocks the Owner's own complete response if it fails.
    if (data.assignedTo) {
      try {
        await notifyCaretaker(data.assignedTo, data.farmId, "taskCompletedByOwner", {
          taskTitle: data.title,
          sowId: data.sowId ?? null,
          taskId: req.params.id,
        });
      } catch (notifyError) {
        logFirestoreError(notifyError);
      }
    }

    const saved = await ref.get();
    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to complete task." });
  }
};

// POST /api/tasks/:id/reopen — mark a completed task incomplete again.
// Farm-scoped, and only the person who actually completed it may reopen it
// (resolveCompletedByIdentity — never a proxy via assignedTo/role): a
// Caretaker-completed task cannot be reopened through this Owner route, only
// through reopenMyTask by that same Caretaker. A not-yet-completed task has
// no completer to check against (`resolveCompletedByIdentity` returns null),
// so this stays a harmless no-op for it, exactly as before. Clears ALL
// completion metadata (completedAt/completedBy/completionNotes), matching
// reopenMyTask below, so a later completion never inherits a stale completer
// identity or notes from a previous completion cycle.
const reopenTask = async (req, res) => {
  try {
    const ref = tasksCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    if (!canReopenTask(snap.data(), req.user.uid)) {
      return res.status(403).json({
        success: false,
        message: "Only the person who completed this task can reopen it.",
      });
    }

    await ref.update({
      completed: false,
      completedAt: null,
      completionNotes: null,
      completedBy: null,
      updatedAt: new Date(),
    });

    const saved = await ref.get();
    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    logFirestoreError(error);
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
    const data = snap.data();

    await ref.delete();

    // Notify the Caretaker this task was assigned to, if any — captured
    // above BEFORE the delete, since the doc (and its title) won't exist to
    // read afterward. Never blocks the Owner's own delete response if it
    // fails.
    if (data.assignedTo) {
      try {
        await notifyCaretaker(data.assignedTo, data.farmId, "taskDeletedByOwner", {
          taskTitle: data.title,
          sowId: data.sowId ?? null,
        });
      } catch (notifyError) {
        logFirestoreError(notifyError);
      }
    }

    res.json({ success: true, message: "Task deleted successfully." });
  } catch (error) {
    logFirestoreError(error);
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

    const nameCache = new Map();
    const tasks = (
      await Promise.all(
        tasksSnap.docs
          .filter((doc) => myIds.has(doc.id))
          .map((doc) => serializeTask(doc, nameCache))
      )
    ).sort((a, b) => `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`));

    res.json({ success: true, tasks });
  } catch (error) {
    logFirestoreError(error);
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

// Requirement 17 — every Caretaker task action that materially affects the
// Owner gets the same one-shot notification treatment as `taskCompleted`
// above: reopening/undoing, creating their own task, editing their own task,
// and deleting their own task. All five share the same {caretakerName,
// taskTitle} payload shape read from the Caretaker's point of view.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a Caretaker-initiated task event. Exported
 *  for tests. */
const buildOwnerNotification = (type, fields) => {
  if (
    type !== "taskCompleted" &&
    type !== "taskReopened" &&
    type !== "taskCreated" &&
    type !== "taskEdited" &&
    type !== "taskDeleted"
  ) {
    return null;
  }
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

// ── Owner-assigns-task-to-Caretaker notification ────────────────────────────
// One-shot, per-assignment-event notification for the assigned Caretaker —
// the inverse direction of notifyOwner above. Stored the same way every other
// Caretaker-facing notification is (`caretakerId` field, not `ownerId` — see
// notificationController.js's `upsertMyNotification`), but written directly
// with `.add()` rather than through an eventKey, since this is a one-shot
// action-event, not a lazily-regenerated reminder: a genuine reassignment is
// a new event and should notify again, same rationale as taskCompleted above.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a Caretaker-facing task event —
 *  "taskAssigned" (Owner assigns them a task), "taskCompletedByOwner" (the
 *  Owner, not the Caretaker, completes their assigned task — the inverse of
 *  the Caretaker->Owner "taskCompleted" notification above; kept as its own
 *  type rather than reusing "taskCompleted" since that type's payload/copy is
 *  written from the Owner's point of view and would be confusing read from
 *  the Caretaker's), "taskEditedByOwner" (Owner edits a field on their
 *  already-assigned task, no reassignment involved — reassignment stays
 *  "taskAssigned" instead), or "taskDeletedByOwner" (Owner deletes their
 *  assigned task — `taskId` is deliberately omitted from this one, since the
 *  task no longer exists to navigate to). Exported for tests. */
const buildCaretakerNotification = (type, fields) => {
  if (
    type !== "taskAssigned" &&
    type !== "taskCompletedByOwner" &&
    type !== "taskEditedByOwner" &&
    type !== "taskDeletedByOwner"
  ) {
    return null;
  }
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: null,
    taskId: type === "taskDeletedByOwner" ? null : fields.taskId ?? null,
    healthAssessmentId: null,
    data: { taskTitle: fields.taskTitle || "" },
  };
};

const notifyCaretaker = async (caretakerId, farmId, type, fields) => {
  const notification = buildCaretakerNotification(type, fields);
  if (!notification) return;
  await notificationsCollection().add({
    caretakerId,
    farmId,
    ...notification,
    read: false,
    readAt: null,
    createdAt: new Date(),
  });
};

// Pure: an assignment notification fires only when `assignedTo` is part of
// the update AND actually changes to a different, real caretaker id — never
// on an unrelated edit (assignedTo untouched, `next === undefined`), and
// never on a no-op re-save of the same assignee. `next === null` (unassign)
// never notifies either — there is no one to tell. Exported for tests.
const shouldNotifyAssignment = (previous, next) =>
  Boolean(next) && next !== previous;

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
      logFirestoreError(notifyError);
    }

    const saved = await ref.get();
    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to complete task." });
  }
};

// POST /api/tasks/mine/:id/reopen — Phase 5. The signed-in Caretaker
// un-completes one of their own visible tasks, matching the Figma direct-
// toggle behavior. Same visibility check as complete — a Caretaker can never
// reopen an arbitrary task by guessing its id. Additionally, only the person
// who actually completed it may reopen it (resolveCompletedByIdentity): if
// the Owner completed this Caretaker-assigned task themselves, the assigned
// Caretaker can still see it (visibility is unaffected) but cannot reopen it
// here — only that Owner can, via reopenTask above.
const reopenMyTask = async (req, res) => {
  try {
    const resolved = await resolveMyVisibleTask(req, req.params.id);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    const { caretaker, ref, data } = resolved;

    if (!canReopenTask(data, req.user.uid)) {
      return res.status(403).json({
        success: false,
        message: "Only the person who completed this task can reopen it.",
      });
    }

    await ref.update({
      completed: false,
      completedAt: null,
      completionNotes: null,
      completedBy: null,
      updatedAt: new Date(),
    });

    // Requirement 17 — notify the Owner. Never blocks the caretaker's own
    // reopen response if it fails.
    try {
      await notifyOwner(caretaker.data().ownerId, caretaker.data().farmId, "taskReopened", {
        caretakerName: actingCaretakerName(req),
        taskTitle: data.title,
        sowId: data.sowId ?? null,
        taskId: req.params.id,
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    const saved = await ref.get();
    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to reopen task." });
  }
};

// POST /api/tasks/mine — the signed-in Caretaker creates a task for
// themselves. `assignedTo`/`createdBy` are always forced to the caller's own
// identity server-side (their own caretaker relationship id / verified uid)
// and NEVER read from the request body — a Caretaker cannot assign the task
// to another Caretaker or to the Owner by any client-supplied value, because
// no client-supplied `assignedTo` is ever consulted here at all.
// `ownerId`/`farmId` come from the caller's own resolved caretaker record, so
// the task is immediately visible/manageable through the Owner's existing
// farm-scoped routes exactly like an Owner-created task (`inFarm` only
// checks `farmId`/`ownerId`, both of which are set correctly here). A
// `sowId`, if given, must both belong to this farm AND already be assigned to
// this caretaker — a Caretaker cannot attach their task to an arbitrary
// farm sow, mirroring `resolveMyVisibleTask`'s own sow-ownership check.
const createMyTask = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }
    const caretakerData = caretaker.data();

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
      const sowSnap = await sowsCollection().doc(body.sowId).get();
      const isMySow =
        sowSnap.exists &&
        sowSnap.data().farmId === caretakerData.farmId &&
        sowSnap.data().assignedTo === caretaker.id;
      if (!isMySow) {
        return res.status(400).json({ success: false, message: "Sow not found." });
      }
      sowId = body.sowId;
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
      completionNotes: null,
      completedBy: null,
      farmId: caretakerData.farmId,
      ownerId: caretakerData.ownerId,
      assignedTo: caretaker.id,
      createdBy: req.user.uid,
      createdAt: now,
      updatedAt: now,
    });

    // Requirement 17 — notify the Owner. Never blocks the caretaker's own
    // create response if it fails.
    try {
      await notifyOwner(caretakerData.ownerId, caretakerData.farmId, "taskCreated", {
        caretakerName: actingCaretakerName(req),
        taskTitle: title,
        sowId,
        taskId: docRef.id,
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    const saved = await docRef.get();
    res.status(201).json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to create task." });
  }
};

// Pure: a Caretaker may edit/delete only a task they themselves created —
// `createdBy` is the caller's own verified uid, set once at creation
// (`createMyTask`) and never re-assignable. Being visible to the caller via
// `isTaskVisibleToCaretaker` (directly assigned, or tied to one of their
// sows) is NOT sufficient on its own: a task the Owner assigned to this
// Caretaker is visible/completable/reopenable, but not editable/deletable by
// them — only authorship grants that. Exported for unit testing without a
// Firestore connection.
const isTaskOwnedByCreator = (taskData, callerUid) =>
  Boolean(taskData) && Boolean(callerUid) && taskData.createdBy === callerUid;

// PATCH /api/tasks/mine/:id — the signed-in Caretaker edits a task THEY
// created. Same field validation as the Owner's own updateTask, minus
// `assignedTo` — a Caretaker's own task always stays assigned to themselves,
// so there is nothing to reassign and no client-supplied `assignedTo` is
// ever consulted here.
const updateMyTask = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }
    const caretakerData = caretaker.data();

    const ref = tasksCollection().doc(req.params.id);
    const snap = await ref.get();
    if (
      !snap.exists ||
      snap.data().farmId !== caretakerData.farmId ||
      !isTaskOwnedByCreator(snap.data(), req.user.uid)
    ) {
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
        const sowSnap = await sowsCollection().doc(body.sowId).get();
        const isMySow =
          sowSnap.exists &&
          sowSnap.data().farmId === caretakerData.farmId &&
          sowSnap.data().assignedTo === caretaker.id;
        if (!isMySow) {
          return res.status(400).json({ success: false, message: "Sow not found." });
        }
        updates.sowId = body.sowId;
      }
    }

    await ref.update(updates);

    // Requirement 17 — notify the Owner, but only on an actual field change
    // (never on a no-op re-save of the same values). Never blocks the
    // caretaker's own update response if it fails.
    if (Object.keys(updates).some((key) => key !== "updatedAt")) {
      try {
        await notifyOwner(caretakerData.ownerId, caretakerData.farmId, "taskEdited", {
          caretakerName: actingCaretakerName(req),
          taskTitle: updates.title ?? snap.data().title,
          sowId: updates.sowId !== undefined ? updates.sowId : snap.data().sowId ?? null,
          taskId: req.params.id,
        });
      } catch (notifyError) {
        logFirestoreError(notifyError);
      }
    }

    const saved = await ref.get();
    res.json({ success: true, task: await serializeTask(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to update task." });
  }
};

// DELETE /api/tasks/mine/:id — the signed-in Caretaker deletes a task THEY
// created. Never permits deleting a task merely assigned to them by the
// Owner — see isTaskOwnedByCreator.
const deleteMyTask = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }

    const ref = tasksCollection().doc(req.params.id);
    const snap = await ref.get();
    if (
      !snap.exists ||
      snap.data().farmId !== caretaker.data().farmId ||
      !isTaskOwnedByCreator(snap.data(), req.user.uid)
    ) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }
    const data = snap.data();

    await ref.delete();

    // Requirement 17 — notify the Owner. Captured above BEFORE the delete,
    // since the doc (and its title) won't exist to read afterward. Never
    // blocks the caretaker's own delete response if it fails.
    try {
      await notifyOwner(caretaker.data().ownerId, caretaker.data().farmId, "taskDeleted", {
        caretakerName: actingCaretakerName(req),
        taskTitle: data.title,
        sowId: data.sowId ?? null,
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    res.json({ success: true, message: "Task deleted successfully." });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to delete task." });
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
  createMyTask,
  updateMyTask,
  deleteMyTask,
  listCaretakerManagementTasks,
  // exported for unit tests (pure functions / no Firestore call)
  filterMyTasks,
  isTaskVisibleToCaretaker,
  isOwnerTask,
  isCaretakerManagementTask,
  isCaretakerAssignable,
  buildOwnerNotification,
  buildCaretakerNotification,
  shouldNotifyAssignment,
  resolveCompletedByIdentity,
  canReopenTask,
  isTaskOwnedByCreator,
};
