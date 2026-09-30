const { logFirestoreError } = require("../utils/logFirestoreError");
const { db } = require("../config/firebase");
const {
  ASSESSMENT_FIELDS,
  calculateAssessmentRisk,
} = require("../utils/assessment");

const assessmentsCollection = () => db.collection("healthAssessments");
const breedingsCollection = () => db.collection("breedings");
const sowsCollection = () => db.collection("sows");
const caretakersCollection = () => db.collection("caretakers");
const notificationsCollection = () => db.collection("notifications");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FIELD_KEYS = Object.keys(ASSESSMENT_FIELDS);
const MAX_PHOTOS = 5;
// Firestore caps a document at ~1 MiB. Photos are base64 data URLs stored inline
// (the prototype does the same); keep well under the limit with headroom for the
// rest of the document.
const MAX_PHOTOS_BYTES = 900_000;
const MS_PER_DAY = 86_400_000;

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

// A document belongs to the request's active farm.
const inFarm = (data, req) =>
  data && data.farmId === req.farmId && data.ownerId === req.user.uid;

// Resolves the CALLER's own caretaker relationship from their verified
// Firebase uid — never from a client-supplied id, and never via `resolveFarm`
// (Owner-only, doesn't run before this route). Only an "active" relationship
// counts; pending/declined resolve to null, same as sowController.js.
const findMyActiveCaretaker = async (req) => {
  const snap = await caretakersCollection()
    .where("caretakerUid", "==", req.user.uid)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return doc.data().status === "active" ? doc : null;
};

// Pure: assessments already scoped to one farm, filtered to only those
// belonging to a sow in `mySowIds`. Filters on the assessment's OWN stored
// `sowId` field — never a client-supplied breedingId or other identifier —
// satisfying the security invariant that a Caretaker only ever receives
// health-assessment data for a sow that is actually assigned to them.
const filterMyAssessments = (assessmentDocsData, mySowIds) =>
  assessmentDocsData.filter((a) => mySowIds.has(a.sowId));

// Pure: true when `caretaker` may create/update a health assessment for the
// sow behind `breedingData`/`sowData` — same farm, sow assigned to them.
// Unlike farrowing, there is no separate access flag: any active caretaker
// may assess any of their own assigned sows, matching the Tasks/Calendar
// scoping (`isTaskVisibleToCaretaker`), not the farrowingAccess-gated
// `isFarrowableByCaretaker`. Exported for unit tests (no Firestore call).
const isAssessableByCaretaker = (breedingData, sowData, caretaker) =>
  Boolean(breedingData) &&
  Boolean(sowData) &&
  Boolean(caretaker) &&
  breedingData.farmId === caretaker.farmId &&
  sowData.assignedTo === caretaker.id;

// Resolves the caller's active caretaker relationship and verifies a single
// breeding both belongs to their farm and is for a sow assigned to them (see
// `isAssessableByCaretaker`). Returns `{ caretaker, breeding }` on success or
// `null` otherwise (caller should respond 404) — a Caretaker can never create
// an assessment against an arbitrary breeding by guessing its id, and a
// client-supplied caretakerId is never accepted or trusted.
const resolveMyAssessableBreeding = async (req, breedingId) => {
  const caretakerDoc = await findMyActiveCaretaker(req);
  if (!caretakerDoc) return null;
  const caretaker = {
    id: caretakerDoc.id,
    farmId: caretakerDoc.data().farmId,
  };

  const breedingSnap = await breedingsCollection().doc(breedingId).get();
  if (!breedingSnap.exists) return null;
  const breeding = breedingSnap.data();

  const sowSnap = await sowsCollection().doc(breeding.sowId).get();
  const sowData = sowSnap.exists ? sowSnap.data() : null;

  if (!isAssessableByCaretaker(breeding, sowData, caretaker)) return null;
  return { caretaker, breeding };
};

// Resolves the caller's active caretaker relationship and verifies a single
// existing health assessment both belongs to their farm and is for a sow
// assigned to them — the same scoping `filterMyAssessments` enforces for
// listing, reused here for a single-record edit. Returns `{ caretaker, ref,
// data }` on success or `null` otherwise (caller should respond 404).
const resolveMyOwnedAssessment = async (req, assessmentId) => {
  const caretakerDoc = await findMyActiveCaretaker(req);
  if (!caretakerDoc) return null;
  const caretaker = {
    id: caretakerDoc.id,
    farmId: caretakerDoc.data().farmId,
  };

  const ref = assessmentsCollection().doc(assessmentId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const data = snap.data();
  if (data.farmId !== caretaker.farmId) return null;

  const sowSnap = await sowsCollection().doc(data.sowId).get();
  const sowData = sowSnap.exists ? sowSnap.data() : null;
  if (!sowData || sowData.assignedTo !== caretaker.id) return null;

  return { caretaker, ref, data };
};

// "Name • Role" credit line for Action Taken — same name resolution as
// submittedByName, plus the caller's role (roleMiddleware's req.userProfile),
// matching the Figma prototype's format. Recomputed fresh every time
// actionTaken is set/changed so the credit always reflects who saved it.
// ── Owner-notify-on-Caretaker-action (Requirement 17) ───────────────────────
// One-shot action-event notification for the Owner, mirroring
// `taskController.js`'s `notifyOwner`/`buildOwnerNotification` pair. Not
// idempotent by design (no eventKey-as-doc-id dedup): submitting a health
// assessment is a one-shot event. Duplicated (rather than imported) per this
// project's per-controller convention.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a submitted health assessment. Exported
 *  for tests. */
const buildOwnerNotification = (type, fields) => {
  if (type !== "healthAssessmentCreated") return null;
  return {
    type,
    sowId: fields.sowId ?? null,
    breedingId: fields.breedingId ?? null,
    taskId: null,
    healthAssessmentId: fields.healthAssessmentId ?? null,
    data: {
      caretakerName: fields.caretakerName || "",
      sowNumber: fields.sowNumber || "",
      riskLevel: fields.riskLevel || "",
    },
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

const actionByLabel = (req) => {
  const name = req.userProfile?.displayName || req.userProfile?.email || "Owner";
  const role = req.userProfile?.role || "Owner";
  return `${name} • ${role}`;
};

// Philippine-time calendar day (UTC+8), as a "YYYY-MM-DD" string and as the
// midnight epoch used for the gestation-day calculation. Mirrors the web
// client's Manila helpers in web/src/lib/dates.ts.
const manilaToday = () => {
  const shifted = new Date(Date.now() + 8 * 3_600_000);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth();
  const d = shifted.getUTCDate();
  return {
    string: `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    midnightMs: Date.UTC(y, m, d),
  };
};

// Whole days elapsed since the breeding date, clamped to >= 0 — same formula as
// web/src/lib/gestation.ts `gestationDay`.
const gestationDayFor = (breedingDate, midnightMs) => {
  const start = Date.parse(`${breedingDate}T00:00:00Z`);
  if (Number.isNaN(start)) return 0;
  return Math.max(0, Math.floor((midnightMs - start) / MS_PER_DAY));
};

// Shape returned to clients — matches the HealthAssessment type in
// web/src/lib/types.ts.
const serializeAssessment = (doc) => {
  const data = doc.data();
  return {
    id: doc.id,
    breedingId: data.breedingId,
    sowId: data.sowId,
    sowNumber: data.sowNumber || "",
    assessmentDate: data.assessmentDate,
    gestationDay: data.gestationDay ?? 0,
    appetite: data.appetite,
    activityLevel: data.activityLevel,
    movement: data.movement,
    physicalCondition: data.physicalCondition,
    behavior: data.behavior,
    otherSigns: data.otherSigns,
    notes: data.notes ?? "",
    photos: Array.isArray(data.photos) ? data.photos : [],
    riskLevel: data.riskLevel,
    riskIndicators: Array.isArray(data.riskIndicators) ? data.riskIndicators : [],
    recommendation: data.recommendation || "",
    actionTaken: data.actionTaken || "",
    actionTakenBy: data.actionTakenBy || "",
    submittedBy: data.submittedBy,
    submittedByName: data.submittedByName || "",
    farmId: data.farmId ?? null,
    ownerId: data.ownerId,
    createdAt: toISO(data.createdAt),
  };
};

// Validate one checklist answer against its allowed set.
const validField = (key, value) =>
  typeof value === "string" && ASSESSMENT_FIELDS[key].includes(value);

// Validate the optional photos payload. Returns { error } or { value }.
const parsePhotos = (raw) => {
  if (raw === undefined || raw === null) return { value: [] };
  if (!Array.isArray(raw)) {
    return { error: "photos must be an array of image data URLs." };
  }
  if (raw.length > MAX_PHOTOS) {
    return { error: `A maximum of ${MAX_PHOTOS} photos is allowed.` };
  }
  for (const item of raw) {
    if (typeof item !== "string" || !item.startsWith("data:image/")) {
      return { error: "Each photo must be an image data URL." };
    }
  }
  const bytes = Buffer.byteLength(JSON.stringify(raw), "utf8");
  if (bytes > MAX_PHOTOS_BYTES) {
    return {
      error:
        "The attached photos are too large. Remove one or use smaller images.",
    };
  }
  return { value: raw };
};

// Fetch a health assessment and confirm it belongs to the request's active farm.
const getOwned = async (id, req) => {
  const ref = assessmentsCollection().doc(id);
  const snap = await ref.get();
  if (!snap.exists || !inFarm(snap.data(), req)) return null;
  return { ref, data: snap.data() };
};

// GET /api/health-assessments — every assessment in the request's active farm,
// newest first. A single equality filter needs no composite Firestore index.
const listAssessments = async (req, res) => {
  try {
    const snapshot = await assessmentsCollection()
      .where("farmId", "==", req.farmId)
      .get();

    const assessments = snapshot.docs.map(serializeAssessment).sort((a, b) => {
      const byDate = String(b.assessmentDate).localeCompare(
        String(a.assessmentDate)
      );
      if (byDate !== 0) return byDate;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });

    res.json({ success: true, assessments });
  } catch (error) {
    logFirestoreError(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to load health assessments." });
  }
};

// GET /api/health-assessments/mine — Caretaker-only. Every health assessment
// for a sow assigned to the CALLER's own (active) caretaker relationship,
// scoped to that relationship's farm. Filters on each assessment's own stored
// `sowId` (never a client-supplied breedingId or other identifier) — a
// Caretaker cannot request another Caretaker's health-assessment data.
const getMyHealthAssessments = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req);
    if (!caretaker) {
      return res.status(404).json({
        success: false,
        message: "No active caretaker relationship found for this account.",
      });
    }
    const farmId = caretaker.data().farmId;

    const sowsSnap = await sowsCollection().where("farmId", "==", farmId).get();
    const mySowIds = new Set(
      sowsSnap.docs
        .filter((doc) => doc.data().assignedTo === caretaker.id)
        .map((doc) => doc.id)
    );

    const snapshot = await assessmentsCollection()
      .where("farmId", "==", farmId)
      .get();
    const plain = snapshot.docs.map((doc) => ({ id: doc.id, sowId: doc.data().sowId }));
    const myIds = new Set(filterMyAssessments(plain, mySowIds).map((a) => a.id));

    const assessments = snapshot.docs
      .filter((doc) => myIds.has(doc.id))
      .map(serializeAssessment)
      .sort((a, b) => {
        const byDate = String(b.assessmentDate).localeCompare(String(a.assessmentDate));
        if (byDate !== 0) return byDate;
        return String(b.createdAt).localeCompare(String(a.createdAt));
      });

    res.json({ success: true, assessments });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({
      success: false,
      message: "Failed to load your assigned health assessments.",
    });
  }
};

// POST /api/health-assessments/mine — Caretaker-only. Creates a new health
// assessment against an active (confirmed, not completed) breeding for one of
// the caller's own assigned sows. Identical validation and risk calculation
// to createAssessment — nothing here re-implements or duplicates that logic.
// `submittedBy`/`submittedByName` already generically capture the actual
// actor's identity (no new structured field needed, unlike farrowedBy).
// `ownerId`/`farmId` are inherited from the breeding so the assessment stays
// visible/editable through the Owner's existing farm-scoped checks exactly
// as if the Owner had recorded it themselves.
const createMyAssessment = async (req, res) => {
  try {
    const body = req.body || {};

    if (!body.breedingId || typeof body.breedingId !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "breedingId is required." });
    }

    const resolved = await resolveMyAssessableBreeding(req, body.breedingId);
    if (!resolved) {
      return res
        .status(404)
        .json({ success: false, message: "Breeding not found." });
    }
    const { breeding } = resolved;

    if (breeding.completed) {
      return res.status(409).json({
        success: false,
        message: "This gestation is already completed.",
      });
    }
    if (breeding.pregnancyStatus !== "confirmed") {
      return res.status(409).json({
        success: false,
        message: "Health assessments are only for confirmed gestations.",
      });
    }

    const form = {};
    for (const key of FIELD_KEYS) {
      if (!validField(key, body[key])) {
        return res.status(400).json({
          success: false,
          message: `${key} must be one of: ${ASSESSMENT_FIELDS[key].join(", ")}.`,
        });
      }
      form[key] = body[key];
    }

    const photos = parsePhotos(body.photos);
    if (photos.error) {
      return res.status(400).json({ success: false, message: photos.error });
    }

    const actionTaken =
      typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";

    const today = manilaToday();
    const risk = calculateAssessmentRisk(form);
    const now = new Date();

    const docRef = await assessmentsCollection().add({
      breedingId: body.breedingId,
      sowId: breeding.sowId,
      sowNumber: breeding.sowNumber || "",
      assessmentDate: today.string,
      gestationDay: gestationDayFor(breeding.breedingDate, today.midnightMs),
      ...form,
      notes: typeof body.notes === "string" ? body.notes.trim() : "",
      photos: photos.value,
      riskLevel: risk.riskLevel,
      riskIndicators: risk.riskIndicators,
      recommendation: risk.recommendation,
      actionTaken,
      actionTakenBy: actionTaken ? actionByLabel(req) : "",
      submittedBy: req.user.uid,
      submittedByName: req.userProfile?.displayName || req.userProfile?.email || "Caretaker",
      farmId: breeding.farmId,
      ownerId: breeding.ownerId,
      createdAt: now,
      updatedAt: now,
    });

    // Requirement 17 — notify the Owner. Never blocks the caretaker's own
    // submit response if it fails.
    try {
      await notifyOwner(breeding.ownerId, breeding.farmId, "healthAssessmentCreated", {
        caretakerName: req.userProfile?.displayName || req.userProfile?.email || "Caretaker",
        sowId: breeding.sowId,
        breedingId: body.breedingId,
        healthAssessmentId: docRef.id,
        sowNumber: breeding.sowNumber || "",
        riskLevel: risk.riskLevel,
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    const saved = await docRef.get();
    res
      .status(201)
      .json({ success: true, assessment: serializeAssessment(saved) });
  } catch (error) {
    logFirestoreError(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to save health assessment." });
  }
};

// PATCH /api/health-assessments/mine/:id — Caretaker-only. Edits the
// checklist answers / notes / photos / Action Taken of an assessment for one
// of the caller's own assigned sows. Identical validation and risk
// recalculation to updateAssessment — nothing here re-implements or
// duplicates that logic.
const updateMyAssessment = async (req, res) => {
  try {
    const resolved = await resolveMyOwnedAssessment(req, req.params.id);
    if (!resolved) {
      return res
        .status(404)
        .json({ success: false, message: "Health assessment not found." });
    }
    const owned = resolved;

    const body = req.body || {};
    const updates = { updatedAt: new Date() };
    const mergedForm = {};

    for (const key of FIELD_KEYS) {
      if (body[key] !== undefined) {
        if (!validField(key, body[key])) {
          return res.status(400).json({
            success: false,
            message: `${key} must be one of: ${ASSESSMENT_FIELDS[key].join(
              ", "
            )}.`,
          });
        }
        updates[key] = body[key];
        mergedForm[key] = body[key];
      } else {
        mergedForm[key] = owned.data[key];
      }
    }

    if (body.notes !== undefined) {
      updates.notes = typeof body.notes === "string" ? body.notes.trim() : "";
    }

    if (body.photos !== undefined) {
      const photos = parsePhotos(body.photos);
      if (photos.error) {
        return res.status(400).json({ success: false, message: photos.error });
      }
      updates.photos = photos.value;
    }

    if (body.actionTaken !== undefined) {
      const trimmed =
        typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";
      updates.actionTaken = trimmed;
      updates.actionTakenBy = trimmed ? actionByLabel(req) : "";
    }

    const risk = calculateAssessmentRisk(mergedForm);
    updates.riskLevel = risk.riskLevel;
    updates.riskIndicators = risk.riskIndicators;
    updates.recommendation = risk.recommendation;

    await owned.ref.update(updates);
    const saved = await owned.ref.get();
    res.json({ success: true, assessment: serializeAssessment(saved) });
  } catch (error) {
    logFirestoreError(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to update health assessment." });
  }
};

// POST /api/health-assessments — record a new assessment against an active
// (confirmed, not completed) breeding owned by the caller. sowId, sowNumber,
// gestationDay, assessmentDate and the risk result are all derived server-side.
const createAssessment = async (req, res) => {
  try {
    const body = req.body || {};

    if (!body.breedingId || typeof body.breedingId !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "breedingId is required." });
    }

    const breedingSnap = await breedingsCollection().doc(body.breedingId).get();
    if (!breedingSnap.exists || !inFarm(breedingSnap.data(), req)) {
      return res
        .status(404)
        .json({ success: false, message: "Breeding not found." });
    }
    const breeding = breedingSnap.data();
    if (breeding.completed) {
      return res.status(409).json({
        success: false,
        message: "This gestation is already completed.",
      });
    }
    if (breeding.pregnancyStatus !== "confirmed") {
      return res.status(409).json({
        success: false,
        message: "Health assessments are only for confirmed gestations.",
      });
    }

    const form = {};
    for (const key of FIELD_KEYS) {
      if (!validField(key, body[key])) {
        return res.status(400).json({
          success: false,
          message: `${key} must be one of: ${ASSESSMENT_FIELDS[key].join(", ")}.`,
        });
      }
      form[key] = body[key];
    }

    const photos = parsePhotos(body.photos);
    if (photos.error) {
      return res.status(400).json({ success: false, message: photos.error });
    }

    // Optional at creation time (the mobile checklist captures it inline; the
    // web client saves it separately via a follow-up PATCH after submitting).
    // Freeform text, like notes — no allowed-value validation.
    const actionTaken =
      typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";

    const today = manilaToday();
    const risk = calculateAssessmentRisk(form);
    const now = new Date();

    const docRef = await assessmentsCollection().add({
      breedingId: body.breedingId,
      sowId: breeding.sowId,
      sowNumber: breeding.sowNumber || "",
      assessmentDate: today.string,
      gestationDay: gestationDayFor(breeding.breedingDate, today.midnightMs),
      ...form,
      notes: typeof body.notes === "string" ? body.notes.trim() : "",
      photos: photos.value,
      riskLevel: risk.riskLevel,
      riskIndicators: risk.riskIndicators,
      recommendation: risk.recommendation,
      actionTaken,
      actionTakenBy: actionTaken ? actionByLabel(req) : "",
      submittedBy: req.user.uid,
      submittedByName: req.userProfile?.displayName || req.userProfile?.email || "Owner",
      // Derived from the breeding so an assessment is always linked to the same
      // farm as its breeding + sow.
      farmId: breeding.farmId ?? req.farmId,
      ownerId: req.user.uid,
      createdAt: now,
      updatedAt: now,
    });

    const saved = await docRef.get();
    res
      .status(201)
      .json({ success: true, assessment: serializeAssessment(saved) });
  } catch (error) {
    logFirestoreError(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to save health assessment." });
  }
};

// PATCH /api/health-assessments/:id — edit the checklist answers / notes /
// photos of an existing assessment. The risk result is always recomputed from
// the merged answers. Owner-scoped.
const updateAssessment = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req);
    if (!owned) {
      return res
        .status(404)
        .json({ success: false, message: "Health assessment not found." });
    }

    const body = req.body || {};
    const updates = { updatedAt: new Date() };
    const mergedForm = {};

    for (const key of FIELD_KEYS) {
      if (body[key] !== undefined) {
        if (!validField(key, body[key])) {
          return res.status(400).json({
            success: false,
            message: `${key} must be one of: ${ASSESSMENT_FIELDS[key].join(
              ", "
            )}.`,
          });
        }
        updates[key] = body[key];
        mergedForm[key] = body[key];
      } else {
        mergedForm[key] = owned.data[key];
      }
    }

    if (body.notes !== undefined) {
      updates.notes = typeof body.notes === "string" ? body.notes.trim() : "";
    }

    if (body.photos !== undefined) {
      const photos = parsePhotos(body.photos);
      if (photos.error) {
        return res.status(400).json({ success: false, message: photos.error });
      }
      updates.photos = photos.value;
    }

    // Action Taken — freeform text, additive to the assessment and unrelated
    // to the risk calculation below. Used by: the web Result screen's
    // post-submit Save, and the always-editable Action Taken block in both
    // platforms' History and View screens. Re-stamps actionTakenBy to
    // whoever saves it, matching the Figma prototype's behavior.
    if (body.actionTaken !== undefined) {
      const trimmed =
        typeof body.actionTaken === "string" ? body.actionTaken.trim() : "";
      updates.actionTaken = trimmed;
      updates.actionTakenBy = trimmed ? actionByLabel(req) : "";
    }

    const risk = calculateAssessmentRisk(mergedForm);
    updates.riskLevel = risk.riskLevel;
    updates.riskIndicators = risk.riskIndicators;
    updates.recommendation = risk.recommendation;

    await owned.ref.update(updates);
    const saved = await owned.ref.get();
    res.json({ success: true, assessment: serializeAssessment(saved) });
  } catch (error) {
    logFirestoreError(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to update health assessment." });
  }
};

// DELETE /api/health-assessments/:id — hard delete. Owner-scoped.
const deleteAssessment = async (req, res) => {
  try {
    const owned = await getOwned(req.params.id, req);
    if (!owned) {
      return res
        .status(404)
        .json({ success: false, message: "Health assessment not found." });
    }

    await owned.ref.delete();
    res.json({ success: true, message: "Health assessment deleted." });
  } catch (error) {
    logFirestoreError(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to delete health assessment." });
  }
};

module.exports = {
  listAssessments,
  createAssessment,
  updateAssessment,
  deleteAssessment,
  getMyHealthAssessments,
  createMyAssessment,
  updateMyAssessment,
  // exported for unit tests (pure functions — no Firestore call)
  filterMyAssessments,
  isAssessableByCaretaker,
  buildOwnerNotification,
};
