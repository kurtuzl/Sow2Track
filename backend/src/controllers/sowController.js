const { db } = require("../config/firebase");

const COLLECTION = "sows";

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

const serializeSow = (doc) => {
  const data = doc.data();
  return {
    id: doc.id,
    tagId: data.tagId,
    breed: data.breed ?? "",
    weight: data.weight ?? "",
    status: data.status ?? "Open",
    notes: data.notes ?? "",
    archived: data.archived ?? false,
    archivedAt: toISO(data.archivedAt),
    ownerId: data.ownerId,
    createdAt: toISO(data.createdAt),
  };
};

const listSows = async (req, res) => {
  try {
    const snap = await db
      .collection(COLLECTION)
      .where("ownerId", "==", req.user.uid)
      .orderBy("createdAt", "desc")
      .get();

    res.json({ success: true, sows: snap.docs.map(serializeSow) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load sows." });
  }
};

const getSow = async (req, res) => {
  try {
    const snap = await db.collection(COLLECTION).doc(req.params.id).get();

    if (!snap.exists || snap.data().ownerId !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }

    res.json({ success: true, sow: serializeSow(snap) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load sow." });
  }
};

const createSow = async (req, res) => {
  try {
    const body = req.body || {};
    const tagId = typeof body.tagId === "string" ? body.tagId.trim() : "";

    if (!tagId) {
      return res
        .status(400)
        .json({ success: false, message: "tagId is required." });
    }

    // Duplicate check within this owner's herd (case-insensitive).
    const existing = await db
      .collection(COLLECTION)
      .where("ownerId", "==", req.user.uid)
      .get();

    const clash = existing.docs.some(
      (d) => (d.data().tagId || "").toLowerCase() === tagId.toLowerCase()
    );
    if (clash) {
      return res.status(409).json({
        success: false,
        message: "This Sow ID already exists. Please use a different ID.",
      });
    }

    const now = new Date();
    const doc = {
      tagId,
      breed: typeof body.breed === "string" ? body.breed.trim() : "",
      weight: typeof body.weight === "string" ? body.weight.trim() : "",
      status: "Open",
      notes: typeof body.notes === "string" ? body.notes.trim() : "",
      ownerId: req.user.uid,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await db.collection(COLLECTION).add(doc);
    const saved = await ref.get();
    res.status(201).json({ success: true, sow: serializeSow(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create sow." });
  }
};

// PATCH /api/sows/:id — edit fields and/or archive/restore. Owner-scoped.
const updateSow = async (req, res) => {
  try {
    const ref = db.collection(COLLECTION).doc(req.params.id);
    const snap = await ref.get();

    if (!snap.exists || snap.data().ownerId !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }

    const body = req.body || {};
    const updates = { updatedAt: new Date() };

    if (typeof body.tagId === "string") {
      const nextTag = body.tagId.trim();
      if (!nextTag) {
        return res
          .status(400)
          .json({ success: false, message: "tagId cannot be empty." });
      }

      // Duplicate check within this owner's herd, excluding this sow.
      const owned = await db
        .collection(COLLECTION)
        .where("ownerId", "==", req.user.uid)
        .get();

      const clash = owned.docs.some(
        (d) =>
          d.id !== req.params.id &&
          (d.data().tagId || "").toLowerCase() === nextTag.toLowerCase()
      );
      if (clash) {
        return res.status(409).json({
          success: false,
          message: "This Sow ID already exists. Please use a different ID.",
        });
      }

      updates.tagId = nextTag;
    }

    if (typeof body.breed === "string") updates.breed = body.breed.trim();
    if (typeof body.weight === "string") updates.weight = body.weight.trim();
    if (typeof body.notes === "string") updates.notes = body.notes.trim();

    if (typeof body.archived === "boolean") {
      updates.archived = body.archived;
      updates.archivedAt = body.archived ? new Date() : null;
    }

    await ref.update(updates);
    const saved = await ref.get();
    res.json({ success: true, sow: serializeSow(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update sow." });
  }
};

// DELETE /api/sows/:id — hard delete. Owner-scoped.
const deleteSow = async (req, res) => {
  try {
    const ref = db.collection(COLLECTION).doc(req.params.id);
    const snap = await ref.get();

    if (!snap.exists || snap.data().ownerId !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Sow not found." });
    }

    await ref.delete();
    res.json({ success: true, message: "Sow deleted successfully." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete sow." });
  }
};

module.exports = { listSows, getSow, createSow, updateSow, deleteSow };
