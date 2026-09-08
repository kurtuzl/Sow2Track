const { db } = require("../config/firebase");

const boarsCollection = () => db.collection("boars");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

// Philippine-time calendar day (UTC+8) as "YYYY-MM-DD" — the default
// registration date, matching the web/mobile "today" helpers.
const manilaToday = () => {
  const shifted = new Date(Date.now() + 8 * 3_600_000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
};

// Shape returned to clients — matches the Boar type used by the Sow2Track Web UI
// (web/src/lib/types.ts) and the Flutter Boar model (mobile/lib/models/boar.dart).
const serializeBoar = (doc) => {
  const data = doc.data();
  return {
    id: doc.id,
    boarNumber: data.boarNumber,
    breed: data.breed || "",
    weight: data.weight || "",
    notes: data.notes || "",
    registrationDate: data.registrationDate || null,
    archived: data.archived ?? false,
    archivedAt: toISO(data.archivedAt),
    ownerId: data.ownerId,
    createdAt: toISO(data.createdAt),
  };
};

// GET /api/boars — list every boar that belongs to the signed-in owner.
const getBoars = async (req, res) => {
  try {
    const snapshot = await boarsCollection()
      .where("ownerId", "==", req.user.uid)
      .get();

    const boars = snapshot.docs
      .map(serializeBoar)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    res.json({ success: true, boars });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load boars." });
  }
};

// GET /api/boars/:id — one boar, only if it belongs to the signed-in owner.
const getBoarById = async (req, res) => {
  try {
    const doc = await boarsCollection().doc(req.params.id).get();

    if (!doc.exists || doc.data().ownerId !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Boar not found." });
    }

    res.json({ success: true, boar: serializeBoar(doc) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load boar." });
  }
};

// POST /api/boars — register a new boar for the signed-in owner.
const createBoar = async (req, res) => {
  try {
    const body = req.body || {};
    const boarNumber =
      typeof body.boarNumber === "string" ? body.boarNumber.trim() : "";
    const breed = typeof body.breed === "string" ? body.breed.trim() : "";
    const weight = typeof body.weight === "string" ? body.weight.trim() : "";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    if (!boarNumber) {
      return res
        .status(400)
        .json({ success: false, message: "boarNumber is required." });
    }

    let registrationDate = manilaToday();
    if (body.registrationDate !== undefined) {
      if (
        typeof body.registrationDate !== "string" ||
        !DATE_RE.test(body.registrationDate)
      ) {
        return res.status(400).json({
          success: false,
          message: "registrationDate must be in YYYY-MM-DD format.",
        });
      }
      registrationDate = body.registrationDate;
    }

    // Reject a Boar ID that already exists in this owner's herd (case-insensitive).
    const existing = await boarsCollection()
      .where("ownerId", "==", req.user.uid)
      .get();

    const duplicate = existing.docs.some(
      (doc) =>
        (doc.data().boarNumber || "").toLowerCase() === boarNumber.toLowerCase()
    );

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "This Boar ID already exists. Please use a different ID.",
      });
    }

    const now = new Date();
    const docRef = await boarsCollection().add({
      boarNumber,
      breed,
      weight,
      notes,
      registrationDate,
      archived: false,
      archivedAt: null,
      ownerId: req.user.uid,
      createdAt: now,
      updatedAt: now,
    });

    const saved = await docRef.get();
    res.status(201).json({ success: true, boar: serializeBoar(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create boar." });
  }
};

// PATCH /api/boars/:id — edit fields and/or archive/restore. Owner-scoped.
const updateBoar = async (req, res) => {
  try {
    const ref = boarsCollection().doc(req.params.id);
    const snap = await ref.get();

    if (!snap.exists || snap.data().ownerId !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Boar not found." });
    }

    const body = req.body || {};
    const updates = { updatedAt: new Date() };

    if (typeof body.boarNumber === "string") {
      const next = body.boarNumber.trim();
      if (!next) {
        return res
          .status(400)
          .json({ success: false, message: "boarNumber cannot be empty." });
      }

      const owned = await boarsCollection()
        .where("ownerId", "==", req.user.uid)
        .get();

      const clash = owned.docs.some(
        (doc) =>
          doc.id !== req.params.id &&
          (doc.data().boarNumber || "").toLowerCase() === next.toLowerCase()
      );

      if (clash) {
        return res.status(409).json({
          success: false,
          message: "This Boar ID already exists. Please use a different ID.",
        });
      }

      updates.boarNumber = next;
    }

    if (typeof body.breed === "string") updates.breed = body.breed.trim();
    if (typeof body.weight === "string") updates.weight = body.weight.trim();
    if (typeof body.notes === "string") updates.notes = body.notes.trim();

    if (body.registrationDate !== undefined) {
      if (
        typeof body.registrationDate !== "string" ||
        !DATE_RE.test(body.registrationDate)
      ) {
        return res.status(400).json({
          success: false,
          message: "registrationDate must be in YYYY-MM-DD format.",
        });
      }
      updates.registrationDate = body.registrationDate;
    }

    if (typeof body.archived === "boolean") {
      updates.archived = body.archived;
      updates.archivedAt = body.archived ? new Date() : null;
    }

    await ref.update(updates);
    const saved = await ref.get();
    res.json({ success: true, boar: serializeBoar(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update boar." });
  }
};

// DELETE /api/boars/:id — hard delete. Owner-scoped. Existing breeding records
// keep their stored boarId string (they are not rewritten).
const deleteBoar = async (req, res) => {
  try {
    const ref = boarsCollection().doc(req.params.id);
    const snap = await ref.get();

    if (!snap.exists || snap.data().ownerId !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Boar not found." });
    }

    await ref.delete();
    res.json({ success: true, message: "Boar deleted successfully." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete boar." });
  }
};

module.exports = {
  getBoars,
  getBoarById,
  createBoar,
  updateBoar,
  deleteBoar,
};
