const { logFirestoreError } = require("../utils/logFirestoreError");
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
const BOARS = "boars";
const CARETAKERS = "caretakers";
const NOTIFICATIONS = "notifications";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// A document belongs to the request's active farm. farmId is the scoping
// mechanism; the ownerId check is defense-in-depth.
const inFarm = (data, req) =>
  data && data.farmId === req.farmId && data.ownerId === req.user.uid;

// Resolves the CALLER's own caretaker relationship from their verified
// Firebase uid — never from a client-supplied id, and never via `resolveFarm`
// (Owner-only, doesn't run before this route). Only an "active" relationship
// counts; pending/declined resolve to null, same as sowController.js.
const findMyActiveCaretaker = async (req) => {
  const snap = await db
    .collection(CARETAKERS)
    .where("caretakerUid", "==", req.user.uid)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return doc.data().status === "active" ? doc : null;
};

// Pure: breedings already scoped to one farm, filtered to only those for a
// sow in `mySowIds`. Extracted so the exact filter getMyBreedings relies on
// is unit-testable without a Firestore connection.
const filterMyBreedings = (breedingDocsData, mySowIds) =>
  breedingDocsData.filter((b) => mySowIds.has(b.sowId));

// Pure: true when `caretaker` (their own already-resolved `{ id, farmId }`)
// may record a farrowing for `breedingData` whose sow is `sowData` — active
// caretaker (guaranteed by the caller having resolved via
// `findMyActiveCaretaker`), same farm, and the sow assigned to them. There is
// no separate "farrowing access" grant anymore — assignment alone is
// sufficient, and an unassigned sow remains inaccessible regardless. Does not
// check `completed` (that gets its own 409, not a 404, in the handler).
// Exported for unit tests (no Firestore call).
const isFarrowableByCaretaker = (breedingData, sowData, caretaker) =>
  Boolean(breedingData) &&
  Boolean(sowData) &&
  Boolean(caretaker) &&
  breedingData.farmId === caretaker.farmId &&
  sowData.assignedTo === caretaker.id;

// Resolves the caller's active caretaker relationship and verifies a single
// breeding both belongs to their farm and is one they're allowed to farrow
// (sow assigned to them — see `isFarrowableByCaretaker`). Returns
// `{ caretaker, ref, data }` on success or `null` otherwise (caller should
// respond 404) — a Caretaker can never record a farrowing for an arbitrary
// breeding by guessing its id, and a client-supplied caretakerId is never
// accepted or trusted.
const resolveMyFarrowableBreeding = async (req, breedingId) => {
  const caretakerDoc = await findMyActiveCaretaker(req);
  if (!caretakerDoc) return null;
  const caretaker = {
    id: caretakerDoc.id,
    farmId: caretakerDoc.data().farmId,
  };

  const ref = db.collection(COLLECTION).doc(breedingId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const data = snap.data();

  const sowSnap = await db.collection(SOWS).doc(data.sowId).get();
  const sowData = sowSnap.exists ? sowSnap.data() : null;

  if (!isFarrowableByCaretaker(data, sowData, caretaker)) return null;
  return { caretaker, ref, data };
};

// Confirm a boarId points at a registered boar in the request's active farm
// that is not archived. Returns null on success, or { status, message }.
// Only new writes / explicit boar changes are validated — existing breeding
// records keep whatever boarId string they were saved with.
const checkBoar = async (boarId, req) => {
  const snap = await db.collection(BOARS).doc(String(boarId)).get();
  if (!snap.exists || !inFarm(snap.data(), req)) {
    return { status: 404, message: "Selected boar not found." };
  }
  if (snap.data().archived) {
    return {
      status: 409,
      message: "That boar is archived. Restore it or choose another boar.",
    };
  }
  return null;
};

// Confirm a sowId points at a sow in the request's active farm.
const checkSow = async (sowId, req) => {
  const snap = await db.collection(SOWS).doc(String(sowId)).get();
  return snap.exists && inFarm(snap.data(), req);
};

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
    farrowingDate: data.farrowingDate ?? null,
    totalBorn: data.totalBorn ?? null,
    bornAlive: data.bornAlive ?? null,
    stillborn: data.stillborn ?? null,
    mummified: data.mummified ?? null,
    farrowingNotes: data.farrowingNotes ?? "",
    farrowedBy: data.farrowedBy ?? null,
    actualGestationDays:
      data.completed && data.farrowingDate
        ? actualGestationDays(data.breedingDate, data.farrowingDate)
        : null,
    farmId: data.farmId ?? null,
    ownerId: data.ownerId,
    createdAt: toISO(data.createdAt),
  };
};

// Validate the litter payload shared by POST /:id/farrow and the farrowing-record
// edit path in PATCH /:id. Returns { error } or { value }.
const parseFarrowingResult = (body) => {
  if (!body.farrowingDate || !DATE_RE.test(body.farrowingDate)) {
    return { error: "farrowingDate must be in YYYY-MM-DD format." };
  }
  const value = { farrowingDate: body.farrowingDate };
  for (const key of ["totalBorn", "bornAlive", "stillborn", "mummified"]) {
    const n = Number(body[key]);
    if (!Number.isInteger(n) || n < 0) {
      return { error: `${key} must be a whole number of 0 or more.` };
    }
    value[key] = n;
  }
  const sum = value.bornAlive + value.stillborn + value.mummified;
  if (sum !== value.totalBorn) {
    return {
      error: `Total Born (${value.totalBorn}) must equal Born Alive + Stillborn + Mummified (${sum}).`,
    };
  }
  const rawNotes =
    typeof body.farrowingNotes === "string"
      ? body.farrowingNotes
      : typeof body.notes === "string"
        ? body.notes
        : "";
  value.farrowingNotes = rawNotes.trim();
  return { value };
};

// Fetch a breeding and confirm it belongs to the request's active farm.
const getOwned = async (id, req) => {
  const ref = db.collection(COLLECTION).doc(id);
  const snap = await ref.get();
  if (!snap.exists || !inFarm(snap.data(), req)) return null;
  return { ref, data: snap.data() };
};

// Best-effort sync of the denormalised sow.status. Only touches a sow that is
// in `farmId` — takes the farm id explicitly (not `req`) so both the Owner
// and Caretaker authorized paths can share this exact function: Owner call
// sites pass `req.farmId` (already resolved by `resolveFarm`, identical to
// what `inFarm` was checking), Caretaker call sites pass the caller's own
// resolved caretaker-record farmId. Behavior for Owner is unchanged — same
// farmId, same query, same update.
const setSowStatus = async (sowId, farmId, status) => {
  if (!sowId) return;
  const ref = db.collection(SOWS).doc(sowId);
  const snap = await ref.get();
  if (snap.exists && snap.data().farmId === farmId) {
    await ref.update({ status, updatedAt: new Date() });
  }
};

// All breeding records for one sow (sow ids are globally unique, so a single
// equality filter needs no composite index).
const sowBreedingsOf = async (sowId) =>
  db.collection(COLLECTION).where("sowId", "==", sowId).get();

// Whole days between two YYYY-MM-DD dates, parsed as UTC so the result is
// unaffected by DST/timezone.
const actualGestationDays = (breedingDate, farrowingDate) => {
  const start = new Date(`${breedingDate}T00:00:00Z`);
  const end = new Date(`${farrowingDate}T00:00:00Z`);
  return Math.round((end.getTime() - start.getTime()) / 86400000);
};

// Pure: builds the structured farrowedBy actor persisted on a farrowing
// record. `role` is fixed by which authenticated route called this (never
// client input); `uid` is req.user.uid; `profile` is req.userProfile — the
// users/{uid} doc already resolved by requireRole for both the Owner and
// Caretaker farrow routes, so no extra Firestore read is needed here.
const buildFarrowedBy = (role, uid, profile) => ({
  role,
  userId: uid,
  name: profile?.displayName || profile?.email || role,
});

// Recompute the effective sow.previousGestationDays from her completed
// farrowing history. Called after any change that can affect which farrowing
// is most recent (recording one, editing its date, or deleting/undoing one).
//
// previousGestationDays is the effective value Web/Mobile read. It is derived
// each time, not accumulated: manualPreviousGestationDays (set only via sow
// registration/edit — see sowController.js) is the durable fallback, and the
// most recent completed farrowing with a plausible actual duration (105-125
// days) takes priority over it. A completed farrowing with an implausible
// actual duration is treated as invalid and skipped in favor of an earlier
// one, or the manual value if none remain. manualPreviousGestationDays itself
// is never written here. Never touches a sow outside `farmId`.
//
// Takes `farmId` explicitly (not `req`) for the same reason as `setSowStatus`
// above — this lets both the Owner and Caretaker authorized paths share the
// identical chronology/validity logic. Owner call sites pass `req.farmId`
// (behavior-equivalent to the previous `inFarm(data, req)` check, since
// `req.farmId` is already resolved and owner-scoped by `resolveFarm`).
const syncPreviousGestationDays = async (sowId, farmId) => {
  if (!sowId) return;
  const sowRef = db.collection(SOWS).doc(sowId);
  const sowSnap = await sowRef.get();
  if (!sowSnap.exists || sowSnap.data().farmId !== farmId) return;

  const manual = sowSnap.data().manualPreviousGestationDays ?? null;

  // Newest-first, matching SowDetailsPage.tsx's compareChronology: primarily by
  // createdAt (when the record was actually entered — breedingDate can be
  // back-dated, so it doesn't reliably reflect cycle order), breedingDate only
  // as the tiebreaker. Deliberately NOT farrowingDate — two cycles can share
  // the same farrowingDate, and that must not decide which one is "latest".
  const createdIso = (breeding) => toISO(breeding.createdAt) || "";

  const sowBreedings = await sowBreedingsOf(sowId);
  const completed = sowBreedings.docs
    .filter((d) => d.data().farmId === farmId && d.data().completed && d.data().farrowingDate)
    .map((d) => d.data())
    .sort((a, b) => {
      const byCreated = createdIso(b).localeCompare(createdIso(a));
      if (byCreated !== 0) return byCreated;
      return String(b.breedingDate).localeCompare(String(a.breedingDate));
    });

  let value = manual;
  for (const breeding of completed) {
    const days = actualGestationDays(breeding.breedingDate, breeding.farrowingDate);
    if (Number.isInteger(days) && days >= MIN_GESTATION_DAYS && days <= MAX_GESTATION_DAYS) {
      value = days;
      break;
    }
  }

  await sowRef.update({ previousGestationDays: value, updatedAt: new Date() });
};

const respond = async (res, ref) => {
  const saved = await ref.get();
  res.json({ success: true, breeding: serializeBreeding(saved) });
};

const listBreedings = async (req, res) => {
  try {
    const snap = await db
      .collection(COLLECTION)
      .where("farmId", "==", req.farmId)
      .get();

    const breedings = snap.docs
      .map(serializeBreeding)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    res.json({ success: true, breedings });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to load breedings." });
  }
};

// GET /api/breedings/mine — Caretaker-only. Every breeding for a sow assigned
// to the CALLER's own (active) caretaker relationship, scoped to that
// relationship's farm. The caretaker id is resolved server-side from the
// verified uid — a Caretaker cannot request another Caretaker's breedings.
const getMyBreedings = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }
    const farmId = caretaker.data().farmId;

    const sowsSnap = await db.collection(SOWS).where("farmId", "==", farmId).get();
    const mySowIds = new Set(
      sowsSnap.docs
        .filter((doc) => doc.data().assignedTo === caretaker.id)
        .map((doc) => doc.id)
    );

    const snap = await db.collection(COLLECTION).where("farmId", "==", farmId).get();
    const plain = snap.docs.map((doc) => ({ id: doc.id, sowId: doc.data().sowId }));
    const myIds = new Set(filterMyBreedings(plain, mySowIds).map((b) => b.id));

    const breedings = snap.docs
      .filter((doc) => myIds.has(doc.id))
      .map(serializeBreeding)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    res.json({ success: true, breedings });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({
      success: false,
      message: "Failed to load your assigned breedings.",
    });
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

    // The sow must belong to the active farm.
    if (!(await checkSow(sowId, req))) {
      return res.status(404).json({ success: false, message: "Sow not found." });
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
    const sowBreedings = await sowBreedingsOf(sowId);
    if (
      sowBreedings.docs.some(
        (d) => inFarm(d.data(), req) && !d.data().completed
      )
    ) {
      return res.status(409).json({
        success: false,
        message: `${sowNumber} already has an active breeding. Complete the current gestation before adding a new one.`,
      });
    }

    const cleanBoar = String(boarId).trim();

    // boarId must reference a registered, non-archived boar in the active farm.
    const boarError = await checkBoar(cleanBoar, req);
    if (boarError) {
      return res
        .status(boarError.status)
        .json({ success: false, message: boarError.message });
    }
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
      farmId: req.farmId,
      ownerId: req.user.uid,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await db.collection(COLLECTION).add(doc);
    const saved = await ref.get();
    res.status(201).json({ success: true, breeding: serializeBreeding(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to create breeding." });
  }
};

const updateBreeding = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }

    const body = req.body || {};
    const isFarrowingEdit = body.farrowingDate !== undefined;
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
    if (body.boarId !== undefined) {
      const cleanBoar = String(body.boarId).trim();
      const boarError = await checkBoar(cleanBoar, req);
      if (boarError) {
        return res
          .status(boarError.status)
          .json({ success: false, message: boarError.message });
      }
      updates.boarId = cleanBoar;
    }
    if (typeof body.notes === "string" && body.farrowingDate === undefined) {
      updates.notes = body.notes.trim();
    }

    // Farrowing-record edit (from the "Edit Farrowing Record" modal).
    if (body.farrowingDate !== undefined) {
      const { error, value } = parseFarrowingResult(body);
      if (error) {
        return res.status(400).json({ success: false, message: error });
      }
      Object.assign(updates, value);
    }

    if (updates.breedingDate !== undefined || updates.gestationDays !== undefined) {
      updates.expectedFarrowingDate = computeEFD(
        updates.breedingDate ?? owned.data.breedingDate,
        updates.gestationDays ?? owned.data.gestationDays
      );
    }

    await owned.ref.update(updates);

    // A farrowing-record edit can change which cycle is "most recent completed".
    if (isFarrowingEdit) {
      await syncPreviousGestationDays(owned.data.sowId, req.farmId);
    }

    await respond(res, owned.ref);
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to update breeding." });
  }
};

const confirmPregnancy = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    await owned.ref.update({
      pregnancyStatus: "confirmed",
      breedingAttempts: withLastAttempt(owned.data.breedingAttempts, "confirmed"),
      updatedAt: new Date(),
    });
    await setSowStatus(owned.data.sowId, req.farmId, "In Gestation");
    await respond(res, owned.ref);
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to confirm pregnancy." });
  }
};

const markUnsuccessful = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    await owned.ref.update({
      pregnancyStatus: "unsuccessful",
      breedingAttempts: withLastAttempt(owned.data.breedingAttempts, "unsuccessful"),
      updatedAt: new Date(),
    });
    await setSowStatus(owned.data.sowId, req.farmId, "Open");
    await respond(res, owned.ref);
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to update breeding." });
  }
};

const rebreed = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req);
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

    // Validate only an explicitly-chosen new boar; a carried-over boarId from the
    // previous attempt is left as-is even if that boar was since archived.
    if (body.boarId) {
      const boarError = await checkBoar(boarId, req);
      if (boarError) {
        return res
          .status(boarError.status)
          .json({ success: false, message: boarError.message });
      }
    }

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
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to rebreed sow." });
  }
};

const deleteBreeding = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }

    // If this was the sow's only active breeding, put the sow back to "Open".
    const sowBreedings = await sowBreedingsOf(owned.data.sowId);
    const otherActive = sowBreedings.docs.some(
      (d) => d.id !== req.params.id && inFarm(d.data(), req) && !d.data().completed
    );

    await owned.ref.delete();
    if (!otherActive) {
      await setSowStatus(owned.data.sowId, req.farmId, "Open");
    }

    res.json({ success: true, message: "Breeding record deleted." });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to delete breeding." });
  }
};

// POST /api/breedings/:id/farrow — record the farrowing result and complete the
// gestation. Farm-scoped.
const farrowBreeding = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (owned.data.completed) {
      return res.status(409).json({
        success: false,
        message: "This breeding already has a farrowing record.",
      });
    }

    const { error, value } = parseFarrowingResult(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    await owned.ref.update({
      completed: true,
      ...value,
      farrowedBy: buildFarrowedBy("Owner", req.user.uid, req.userProfile),
      updatedAt: new Date(),
    });

    // This is now the sow's most recent completed cycle.
    await syncPreviousGestationDays(owned.data.sowId, req.farmId);

    // The gestation is over — free the sow unless it has another active breeding.
    const sowBreedings = await sowBreedingsOf(owned.data.sowId);
    const otherActive = sowBreedings.docs.some(
      (d) => d.id !== req.params.id && inFarm(d.data(), req) && !d.data().completed
    );
    if (!otherActive) {
      await setSowStatus(owned.data.sowId, req.farmId, "Open");
    }

    await respond(res, owned.ref);
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to record farrowing." });
  }
};

// DELETE /api/breedings/:id/farrow — remove the farrowing record and reopen the
// gestation. Farm-scoped.
const deleteFarrowingRecord = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req);
    if (!owned) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    if (!owned.data.completed) {
      return res.status(409).json({
        success: false,
        message: "This breeding has no farrowing record to delete.",
      });
    }

    await owned.ref.update({
      completed: false,
      farrowingDate: null,
      totalBorn: null,
      bornAlive: null,
      stillborn: null,
      mummified: null,
      farrowingNotes: "",
      farrowedBy: null,
      updatedAt: new Date(),
    });

    // This record no longer counts as completed — recompute from whatever
    // completed farrowing is now the most recent (or clear to null if none).
    await syncPreviousGestationDays(owned.data.sowId, req.farmId);

    // The pregnancy was previously confirmed — put the sow back in gestation.
    if (owned.data.pregnancyStatus === "confirmed") {
      await setSowStatus(owned.data.sowId, req.farmId, "In Gestation");
    }

    await respond(res, owned.ref);
  } catch (error) {
    logFirestoreError(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to delete farrowing record." });
  }
};

// ── Phase 11 — Owner-notify-on-Caretaker-action ─────────────────────────────
// One-shot action-event notification for the Owner, written inline at the
// moment the caretaker's own farrowing record commits — the inverse of the
// Caretaker-as-recipient notifications in notificationController.js. Not
// idempotent by design (no eventKey-as-doc-id dedup): recording a farrowing
// is a one-shot event. `ownerId` comes from the breeding's own existing
// `ownerId` field (set by the Owner at breeding creation — the same field
// every Owner-scoped `inFarm` check already reads), `farmId` from the
// already-resolved caretaker record — never a client-supplied value.
// Duplicated (rather than imported) per this project's per-controller
// convention — see caretakerController.js's identical-shaped helper.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a recorded farrowing. Exported for tests. */
const buildOwnerNotification = (type, fields) => {
  if (type !== "farrowingRecorded") return null;
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: fields.breedingId ?? null,
    taskId: null,
    healthAssessmentId: null,
    data: {
      caretakerName: fields.caretakerName || "",
      sowNumber: fields.sowNumber || "",
      bornAlive: fields.bornAlive ?? 0,
      totalBorn: fields.totalBorn ?? 0,
    },
  };
};

const notifyOwner = async (ownerId, farmId, type, fields) => {
  const notification = buildOwnerNotification(type, fields);
  if (!notification) return;
  await db.collection(NOTIFICATIONS).add({
    ownerId,
    farmId,
    ...notification,
    read: false,
    readAt: null,
    createdAt: new Date(),
  });
};

// POST /api/breedings/mine/:id/farrow — Phase 7. The signed-in Caretaker
// records a farrowing for one of their own farrowable breedings (active
// caretaker + sow assigned to them). Reuses the
// exact same validation (`parseFarrowingResult`) and synchronization
// (`syncPreviousGestationDays`, `setSowStatus`) the Owner path uses — nothing
// here re-implements or duplicates that logic.
const farrowMyBreeding = async (req, res) => {
  try {
    const resolved = await resolveMyFarrowableBreeding(req, req.params.id);
    if (!resolved) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    const { caretaker, ref, data } = resolved;
    if (data.completed) {
      return res.status(409).json({
        success: false,
        message: "This breeding already has a farrowing record.",
      });
    }

    const { error, value } = parseFarrowingResult(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const farrowedBy = buildFarrowedBy("Caretaker", req.user.uid, req.userProfile);

    await ref.update({
      completed: true,
      ...value,
      farrowedBy,
      updatedAt: new Date(),
    });

    // Phase 11 — notify the Owner. Never blocks the caretaker's own farrow
    // response if it fails.
    try {
      await notifyOwner(data.ownerId, caretaker.farmId, "farrowingRecorded", {
        caretakerName: farrowedBy.name,
        sowId: data.sowId,
        breedingId: req.params.id,
        sowNumber: data.sowNumber,
        bornAlive: value.bornAlive,
        totalBorn: value.totalBorn,
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    // This is now the sow's most recent completed cycle.
    await syncPreviousGestationDays(data.sowId, caretaker.farmId);

    // The gestation is over — free the sow unless it has another active breeding.
    const sowBreedings = await sowBreedingsOf(data.sowId);
    const otherActive = sowBreedings.docs.some(
      (d) =>
        d.id !== req.params.id &&
        d.data().farmId === caretaker.farmId &&
        !d.data().completed
    );
    if (!otherActive) {
      await setSowStatus(data.sowId, caretaker.farmId, "Open");
    }

    await respond(res, ref);
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to record farrowing." });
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
  farrowBreeding,
  deleteFarrowingRecord,
  getMyBreedings,
  farrowMyBreeding,
  // exported for unit tests (pure functions — no Firestore call)
  filterMyBreedings,
  isFarrowableByCaretaker,
  actualGestationDays,
  buildFarrowedBy,
  serializeBreeding,
  buildOwnerNotification,
};
