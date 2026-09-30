const { logFirestoreError } = require("../utils/logFirestoreError");
const { db } = require("../config/firebase");
const {
  MIN_GESTATION_DAYS,
  MAX_GESTATION_DAYS
} = require("../utils/gestation");

const sowsCollection = () => db.collection("sows");
const caretakersCollection = () => db.collection("caretakers");
const notificationsCollection = () => db.collection("notifications");

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

// A document belongs to the request's active farm. `farmId` is the scoping
// mechanism; the `ownerId` check is defense-in-depth (resolveFarm already
// proved req.farmId is an active farm owned by the caller).
const inFarm = (data, req) =>
  data && data.farmId === req.farmId && data.ownerId === req.user.uid;

// Pure: a sow may only be assigned to a caretaker who (a) belongs to the same
// farm as the request and (b) is currently "active" — a pending or declined
// caretaker can never receive a sow assignment. Mirrors `inFarm` above and
// `taskController.js`'s `assertCaretakerInFarm`, with the added status check
// Phase 3 requires (Task.assignedTo's own eligibility rule is unchanged and
// intentionally not touched here).
const isAssignableCaretaker = (data, req) =>
  Boolean(data) &&
  data.farmId === req.farmId &&
  data.ownerId === req.user.uid &&
  data.status === "active";

const assertAssignableCaretaker = async (caretakerId, req) => {
  const snap = await caretakersCollection().doc(caretakerId).get();
  return snap.exists && isAssignableCaretaker(snap.data(), req);
};

// Resolves the CALLER's own caretaker relationship from their verified
// Firebase uid — never from a client-supplied id, and never via `resolveFarm`
// (which is Owner-only and doesn't run before this route). Returns the
// caretaker doc snapshot only if it is currently "active"; null otherwise
// (no relationship at all, or still pending/declined).
const findMyActiveCaretaker = async (req) => {
  const snap = await caretakersCollection()
    .where("caretakerUid", "==", req.user.uid)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return doc.data().status === "active" ? doc : null;
};

// Pure: sows already scoped to one farm (by the Firestore query in
// getMySows), filtered to only those assigned to `caretakerId`. Extracted so
// the exact filter the Caretaker-facing endpoint relies on is unit-testable
// without a Firestore connection.
const filterMySows = (sowDocsData, caretakerId) =>
  sowDocsData.filter((s) => s.assignedTo === caretakerId);

// ── Owner-assigns-sow-to-Caretaker notification ─────────────────────────────
// One-shot, per-assignment-event notification for the assigned Caretaker,
// mirroring `taskController.js`'s `taskAssigned` notification for the same
// event shape on tasks. Written directly with `.add()` rather than through an
// eventKey, since this is a one-shot action-event, not a lazily-regenerated
// reminder — a genuine reassignment is a new event and should notify again.
// Duplicated (rather than imported) per this project's per-controller
// convention — see taskController.js's identical-shaped helper.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a Caretaker-facing sow-assignment event.
 *  Exported for tests. */
const buildCaretakerNotification = (type, fields) => {
  if (type !== "sowAssigned") return null;
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: null,
    taskId: null,
    healthAssessmentId: null,
    data: { tagId: fields.tagId || "" },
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

// Pure: a sow-assignment notification fires only when `assignedTo` is part of
// the update AND actually changes to a different, real caretaker id — never
// on an unrelated edit (assignedTo untouched, `next === undefined`), and
// never on a no-op re-save of the same assignee. `next === null` (unassign)
// never notifies either — there is no one to tell. Exported for tests.
const shouldNotifyAssignment = (previous, next) =>
  Boolean(next) && next !== previous;

// Validates the optional "previous gestation record" field. `undefined` means
// "leave as-is" (caller didn't send the field); `null`/`""` clears it; a valid
// integer in the same [105, 125] range breeding.gestationDays already accepts
// sets it. Returns { skip: true }, { value }, or { error }.
const parsePreviousGestationDays = (raw) => {
  if (raw === undefined) return { skip: true };
  if (raw === null || raw === "") return { value: null };
  const n = Number(raw);
  if (!Number.isInteger(n) || n < MIN_GESTATION_DAYS || n > MAX_GESTATION_DAYS) {
    return {
      error: `previousGestationDays must be an integer between ${MIN_GESTATION_DAYS} and ${MAX_GESTATION_DAYS}.`
    };
  }
  return { value: n };
};

// Shape returned to clients — matches the Sow type used by the Sow2Track Web UI
// (web/src/lib/types.ts).
const serializeSow = (doc) => {
  const data = doc.data();
  return {
    id: doc.id,
    tagId: data.tagId,
    breed: data.breed || "",
    weight: data.weight || "",
    status: data.status || "Open",
    notes: data.notes || "",
    // A sow's own previously-recorded gestation length, if any — offered
    // alongside the 114-day standard when creating a breeding for this sow.
    previousGestationDays: data.previousGestationDays ?? null,
    archived: data.archived ?? false,
    archivedAt: toISO(data.archivedAt),
    // A `caretakers` doc id, or null when unassigned. Mirrors `Task.assignedTo`.
    assignedTo: data.assignedTo ?? null,
    farmId: data.farmId ?? null,
    ownerId: data.ownerId,
    createdAt:
      data.createdAt && typeof data.createdAt.toDate === "function"
        ? data.createdAt.toDate().toISOString()
        : data.createdAt || null
  };
};

// GET /api/sows — every sow in the request's active farm. A single equality
// filter needs no composite Firestore index.
const getSows = async (req, res) => {
  try {
    const snapshot = await sowsCollection()
      .where("farmId", "==", req.farmId)
      .get();

    const sows = snapshot.docs
      .map(serializeSow)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    res.json({
      success: true,
      sows
    });
  } catch (error) {
    logFirestoreError(error);

    res.status(500).json({
      success: false,
      message: "Failed to load sows."
    });
  }
};

// GET /api/sows/mine — Caretaker-only. Every sow assigned to the CALLER's own
// (active) caretaker relationship, scoped to that relationship's farm. The
// caretaker id is resolved server-side from the verified uid — never accepted
// from the client — so a Caretaker cannot request another Caretaker's sows.
const getMySows = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account."
      });
    }

    const snapshot = await sowsCollection()
      .where("farmId", "==", caretaker.data().farmId)
      .get();

    const plain = snapshot.docs.map((doc) => ({
      id: doc.id,
      assignedTo: doc.data().assignedTo
    }));
    const myIds = new Set(filterMySows(plain, caretaker.id).map((s) => s.id));

    const sows = snapshot.docs
      .filter((doc) => myIds.has(doc.id))
      .map(serializeSow)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    res.json({ success: true, sows });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({
      success: false,
      message: "Failed to load your assigned sows."
    });
  }
};

// GET /api/sows/:id — one sow, only if it belongs to the active farm.
const getSowById = async (req, res) => {
  try {
    const doc = await sowsCollection().doc(req.params.id).get();

    if (!doc.exists || !inFarm(doc.data(), req)) {
      return res.status(404).json({
        success: false,
        message: "Sow not found."
      });
    }

    res.json({
      success: true,
      sow: serializeSow(doc)
    });
  } catch (error) {
    logFirestoreError(error);

    res.status(500).json({
      success: false,
      message: "Failed to load sow."
    });
  }
};

// POST /api/sows — register a new sow in the active farm.
const createSow = async (req, res) => {
  try {
    const body = req.body || {};
    const tagId = typeof body.tagId === "string" ? body.tagId.trim() : "";
    const breed = typeof body.breed === "string" ? body.breed.trim() : "";
    const weight = typeof body.weight === "string" ? body.weight.trim() : "";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    if (!tagId) {
      return res.status(400).json({
        success: false,
        message: "tagId is required."
      });
    }

    const previousGestation = parsePreviousGestationDays(
      body.previousGestationDays
    );
    if (previousGestation.error) {
      return res.status(400).json({
        success: false,
        message: previousGestation.error
      });
    }

    // Reject a Sow ID that already exists in this farm (case-insensitive).
    const existing = await sowsCollection()
      .where("farmId", "==", req.farmId)
      .get();

    const duplicate = existing.docs.some(
      (doc) => (doc.data().tagId || "").toLowerCase() === tagId.toLowerCase()
    );

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "This Sow ID already exists. Please use a different ID."
      });
    }

    const now = new Date();

    const initialPreviousGestationDays = previousGestation.skip
      ? null
      : previousGestation.value;

    const docRef = await sowsCollection().add({
      tagId,
      breed,
      weight,
      status: "Open",
      notes,
      previousGestationDays: initialPreviousGestationDays,
      // Preserved separately from previousGestationDays so a later completed
      // farrowing can supersede the effective value without losing what the
      // user actually entered (see breedingController.syncPreviousGestationDays).
      manualPreviousGestationDays: initialPreviousGestationDays,
      farmId: req.farmId,
      ownerId: req.user.uid,
      createdAt: now,
      updatedAt: now
    });

    const saved = await docRef.get();

    res.status(201).json({
      success: true,
      sow: serializeSow(saved)
    });
  } catch (error) {
    logFirestoreError(error);

    res.status(500).json({
      success: false,
      message: "Failed to create sow."
    });
  }
};

// PATCH /api/sows/:id - edit fields and/or archive/restore. Farm-scoped.
const updateSow = async (req, res) => {
  try {
    const ref = sowsCollection().doc(req.params.id);
    const snap = await ref.get();

    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({
        success: false,
        message: "Sow not found."
      });
    }

    const body = req.body || {};
    const updates = { updatedAt: new Date() };

    if (typeof body.tagId === "string") {
      const nextTag = body.tagId.trim();

      if (!nextTag) {
        return res.status(400).json({
          success: false,
          message: "tagId cannot be empty."
        });
      }

      const owned = await sowsCollection()
        .where("farmId", "==", req.farmId)
        .get();

      const clash = owned.docs.some(
        (doc) =>
          doc.id !== req.params.id &&
          (doc.data().tagId || "").toLowerCase() === nextTag.toLowerCase()
      );

      if (clash) {
        return res.status(409).json({
          success: false,
          message: "This Sow ID already exists. Please use a different ID."
        });
      }

      updates.tagId = nextTag;
    }

    if (typeof body.breed === "string") {
      updates.breed = body.breed.trim();
    }

    if (typeof body.weight === "string") {
      updates.weight = body.weight.trim();
    }

    if (typeof body.notes === "string") {
      updates.notes = body.notes.trim();
    }

    const previousGestation = parsePreviousGestationDays(
      body.previousGestationDays
    );
    if (previousGestation.error) {
      return res.status(400).json({
        success: false,
        message: previousGestation.error
      });
    }
    if (!previousGestation.skip) {
      updates.previousGestationDays = previousGestation.value;
      // Keep the manual baseline in sync with whatever the user just entered
      // (or cleared) so it survives as the fallback after a completed
      // farrowing later overwrites the effective value.
      updates.manualPreviousGestationDays = previousGestation.value;
    }

    if (typeof body.archived === "boolean") {
      updates.archived = body.archived;
      updates.archivedAt = body.archived ? new Date() : null;
    }

    if (body.assignedTo !== undefined) {
      if (body.assignedTo === null || body.assignedTo === "") {
        updates.assignedTo = null;
      } else {
        // Effective archived state accounts for an `archived` field arriving
        // in this same request (e.g. a client that races an unarchive with an
        // assignment) rather than only the pre-update snapshot.
        const effectiveArchived =
          updates.archived !== undefined
            ? updates.archived
            : Boolean(snap.data().archived);
        if (effectiveArchived) {
          return res.status(400).json({
            success: false,
            message: "Cannot assign an archived sow."
          });
        }

        const assignable = await assertAssignableCaretaker(body.assignedTo, req);
        if (!assignable) {
          return res.status(400).json({
            success: false,
            message: "Caretaker not found or not active."
          });
        }
        updates.assignedTo = body.assignedTo;
      }
    }

    const previousAssignedTo = snap.data().assignedTo ?? null;
    await ref.update(updates);

    // Notify the newly assigned Caretaker, if any. Never blocks the Owner's
    // own update response if it fails.
    if (shouldNotifyAssignment(previousAssignedTo, updates.assignedTo)) {
      try {
        await notifyCaretaker(updates.assignedTo, req.farmId, "sowAssigned", {
          sowId: req.params.id,
          tagId: updates.tagId ?? snap.data().tagId,
        });
      } catch (notifyError) {
        logFirestoreError(notifyError);
      }
    }

    const saved = await ref.get();

    res.json({
      success: true,
      sow: serializeSow(saved)
    });
  } catch (error) {
    logFirestoreError(error);

    res.status(500).json({
      success: false,
      message: "Failed to update sow."
    });
  }
};

// DELETE /api/sows/:id - hard delete. Farm-scoped.
const deleteSow = async (req, res) => {
  try {
    const ref = sowsCollection().doc(req.params.id);
    const snap = await ref.get();

    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({
        success: false,
        message: "Sow not found."
      });
    }

    await ref.delete();

    res.json({
      success: true,
      message: "Sow deleted successfully."
    });
  } catch (error) {
    logFirestoreError(error);

    res.status(500).json({
      success: false,
      message: "Failed to delete sow."
    });
  }
};

module.exports = {
  getSows,
  getSowById,
  createSow,
  updateSow,
  deleteSow,
  getMySows,
  // exported for unit tests (pure functions — no Firestore call)
  isAssignableCaretaker,
  filterMySows,
  buildCaretakerNotification,
  shouldNotifyAssignment
};
