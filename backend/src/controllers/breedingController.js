const { db } = require("../config/firebase");
const {
  DEFAULT_GESTATION_DAYS,
  MIN_GESTATION_DAYS,
  MAX_GESTATION_DAYS,
  computeEFD,
  withLastAttempt,
} = require("../utils/gestation");

const COLLECTION = "breedings";
const SOWS = "sows";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

const serializeBreeding = (doc) => {
  const data = doc.data();
  return {
    id: doc.id,
    sowId: data.sowId,
    sowNumber: data.sowNumber,
    breed: data.breed ?? "",
    breedingDate: data.breedingDate,
    gestationDays: data.gestationDays,
    expectedFarrowingDate: data.expectedFarrowingDate,
    boarId: data.boarId ?? "",
    notes: data.notes ?? "",
    pregnancyStatus: data.pregnancyStatus,
    breedingAttempts: Array.isArray(data.breedingAttempts)
      ? data.breedingAttempts
      : [],
    completed: Boolean(data.completed),
    ownerId: data.ownerId,
    createdAt: toISO(data.createdAt),
  };
};

// Fetch a breeding and confirm it belongs to the caller.
const getOwned = async (id, uid) => {
  const ref = db.collection(COLLECTION).doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data().ownerId !== uid) return null;
  return { ref, data: snap.data() };
};

// Best-effort sync of the denormalised sow.status. Only touches a sow that
// exists and belongs to the same owner.
const setSowStatus = async (sowId, uid, status) => {
  if (!sowId) return;
  const ref = db.collection(SOWS).doc(sowId);
  const snap = await ref.get();
  if (snap.exists && snap.data().ownerId === uid) {
    await ref.update({ status, updatedAt: new Date() });
  }
};

const respond = async (res, ref) => {
  const saved = await ref.get();
  res.json({ success: true, breeding: serializeBreeding(saved) });
};

const listBreedings = async (req, res) => {
  try {
    const snap = await db
      .collection(COLLECTION)
      .where("ownerId", "==", req.user.uid)
      .orderBy("createdAt", "desc")
      .get();

    res.json({ success: true, breedings: snap.docs.map(serializeBreeding) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load breedings." });
  }
};

const createBreeding = async (req, res) => {
  try {
    const body = req.body || {};
    const { sowId, sowNumber, breedingDate, boarId } = body;

    if (!sowId || !sowNumber || !breedingDate || !boarId) {
      return res.status(400).json({
        success: false,
        message: "sowId, sowNumber, breedingDate, and boarId are required.",
      });
    }
    if (!DATE_RE.test(breedingDate)) {
      return res.status(400).json({
        success: false,
        message: "breedingDate must be in YYYY-MM-DD format.",
      });
    }

    const gestationDays =
      body.gestationDays === undefined
        ? DEFAULT_GESTATION_DAYS
        : Number(body.gestationDays);
    if (
      !Number.isInteger(gestationDays) ||
      gestationDays < MIN_GESTATION_DAYS ||
      gestationDays > MAX_GESTATION_DAYS
    ) {
      return res.status(400).json({
        success: false,
        message: `gestationDays must be an integer between ${MIN_GESTATION_DAYS} and ${MAX_GESTATION_DAYS}.`,
      });
    }

    // One active breeding per sow.
    const sowBreedings = await db
      .collection(COLLECTION)
      .where("ownerId", "==", req.user.uid)
      .where("sowId", "==", sowId)
      .get();
    if (sowBreedings.docs.some((d) => !d.data().completed)) {
      return res.status(409).json({
        success: false,
        message: `${sowNumber} already has an active breeding. Complete the current gestation before adding a new one.`,
      });
    }

    const cleanBoar = String(boarId).trim();
    const now = new Date();
    const doc = {
      sowId,
      sowNumber,
      breed: typeof body.breed === "string" ? body.breed.trim() : "",
      breedingDate,
      gestationDays,
      expectedFarrowingDate: computeEFD(breedingDate, gestationDays),
      boarId: cleanBoar,
      notes: typeof body.notes === "string" ? body.notes.trim() : "",
      pregnancyStatus: "pending",
      breedingAttempts: [
        { date: breedingDate, boarId: cleanBoar, result: "pending" },
      ],
      completed: false,
      ownerId: req.user.uid,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await db.collection(COLLECTION).add(doc);
    const saved = await ref.get();
    res.status(201).json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create breeding." });
  }
};

const updateBreeding = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req.user.uid);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }

    const body = req.body || {};
    const updates = { updatedAt: new Date() };

    if (body.breedingDate !== undefined) {
      if (!DATE_RE.test(body.breedingDate)) {
        return res.status(400).json({
          success: false,
          message: "breedingDate must be in YYYY-MM-DD format.",
        });
      }
      updates.breedingDate = body.breedingDate;
    }
    if (body.gestationDays !== undefined) {
      const days = Number(body.gestationDays);
      if (
        !Number.isInteger(days) ||
        days < MIN_GESTATION_DAYS ||
        days > MAX_GESTATION_DAYS
      ) {
        return res.status(400).json({
          success: false,
          message: `gestationDays must be an integer between ${MIN_GESTATION_DAYS} and ${MAX_GESTATION_DAYS}.`,
        });
      }
      updates.gestationDays = days;
    }
    if (body.boarId !== undefined) updates.boarId = String(body.boarId).trim();
    if (typeof body.notes === "string") updates.notes = body.notes.trim();

    if (updates.breedingDate !== undefined || updates.gestationDays !== undefined) {
      updates.expectedFarrowingDate = computeEFD(
        updates.breedingDate ?? owned.data.breedingDate,
        updates.gestationDays ?? owned.data.gestationDays
      );
    }

    await owned.ref.update(updates);
    await respond(res, owned.ref);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update breeding." });
  }
};

const confirmPregnancy = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req.user.uid);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    await owned.ref.update({
      pregnancyStatus: "confirmed",
      breedingAttempts: withLastAttempt(owned.data.breedingAttempts, "confirmed"),
      updatedAt: new Date(),
    });
    await setSowStatus(owned.data.sowId, req.user.uid, "In Gestation");
    await respond(res, owned.ref);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to confirm pregnancy." });
  }
};

const markUnsuccessful = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req.user.uid);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    await owned.ref.update({
      pregnancyStatus: "unsuccessful",
      breedingAttempts: withLastAttempt(owned.data.breedingAttempts, "unsuccessful"),
      updatedAt: new Date(),
    });
    await setSowStatus(owned.data.sowId, req.user.uid, "Open");
    await respond(res, owned.ref);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update breeding." });
  }
};

const rebreed = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req.user.uid);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }

    const body = req.body || {};
    if (!body.breedingDate || !DATE_RE.test(body.breedingDate)) {
      return res.status(400).json({
        success: false,
        message: "breedingDate (YYYY-MM-DD) is required.",
      });
    }

    const boarId = (body.boarId ? String(body.boarId) : owned.data.boarId || "").trim();
    const attempts = Array.isArray(owned.data.breedingAttempts)
      ? [...owned.data.breedingAttempts]
      : [];
    attempts.push({ date: body.breedingDate, boarId, result: "pending" });

    await owned.ref.update({
      breedingDate: body.breedingDate,
      boarId,
      pregnancyStatus: "pending",
      expectedFarrowingDate: computeEFD(
        body.breedingDate,
        owned.data.gestationDays
      ),
      breedingAttempts: attempts,
      updatedAt: new Date(),
    });
    await respond(res, owned.ref);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to rebreed sow." });
  }
};

const deleteBreeding = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req.user.uid);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }

    // If this was the sow's only active breeding, put the sow back to "Open".
    const sowBreedings = await db
      .collection(COLLECTION)
      .where("ownerId", "==", req.user.uid)
      .where("sowId", "==", owned.data.sowId)
      .get();
    const otherActive = sowBreedings.docs.some(
      (d) => d.id !== req.params.id && !d.data().completed
    );

    await owned.ref.delete();
    if (!otherActive) {
      await setSowStatus(owned.data.sowId, req.user.uid, "Open");
    }

    res.json({ success: true, message: "Breeding record deleted." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete breeding." });
  }
};

module.exports = {
  listBreedings,
  createBreeding,
  updateBreeding,
  confirmPregnancy,
  markUnsuccessful,
  rebreed,
  deleteBreeding,
};
