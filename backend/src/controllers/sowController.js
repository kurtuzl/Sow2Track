const { db } = require("../config/firebase");

const sowsCollection = () => db.collection("sows");

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

// A document belongs to the request's active farm. `farmId` is the scoping
// mechanism; the `ownerId` check is defense-in-depth (resolveFarm already
// proved req.farmId is an active farm owned by the caller).
const inFarm = (data, req) =>
  data && data.farmId === req.farmId && data.ownerId === req.user.uid;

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
    archived: data.archived ?? false,
    archivedAt: toISO(data.archivedAt),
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
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to load sows."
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
    console.error(error);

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

    const docRef = await sowsCollection().add({
      tagId,
      breed,
      weight,
      status: "Open",
      notes,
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
    console.error(error);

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

    if (typeof body.archived === "boolean") {
      updates.archived = body.archived;
      updates.archivedAt = body.archived ? new Date() : null;
    }

    await ref.update(updates);

    const saved = await ref.get();

    res.json({
      success: true,
      sow: serializeSow(saved)
    });
  } catch (error) {
    console.error(error);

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
    console.error(error);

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
  deleteSow
};
