const { db } = require("../config/firebase");

const caretakersCollection = () => db.collection("caretakers");
const tasksCollection = () => db.collection("tasks");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

const isValidEmail = (email) => EMAIL_RE.test(email);

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

// A caretaker relationship document belongs to the request's active farm.
const inFarm = (data, req) =>
  Boolean(data) && data.farmId === req.farmId && data.ownerId === req.user.uid;

// Shape returned to clients. Caretaker-side fields (joinedAt, leaveRequest)
// stay null/absent this phase — nothing can move a record out of "pending"
// yet, since accept/decline is a later, deferred phase.
const serializeCaretaker = (doc) => {
  const data = doc.data();
  return {
    id: doc.id,
    farmId: data.farmId ?? null,
    ownerId: data.ownerId,
    email: data.email,
    status: data.status || "pending",
    farrowingAccess: Boolean(data.farrowingAccess),
    invitedAt: toISO(data.invitedAt),
    joinedAt: toISO(data.joinedAt),
    createdAt: toISO(data.createdAt),
  };
};

// GET /api/caretakers — every caretaker relationship on the request's active
// farm (both pending invitations and, once the later phase ships accept,
// active members). Newest invitation first.
const listCaretakers = async (req, res) => {
  try {
    const snapshot = await caretakersCollection()
      .where("farmId", "==", req.farmId)
      .get();

    const caretakers = snapshot.docs
      .map(serializeCaretaker)
      .sort((a, b) => (b.invitedAt || "").localeCompare(a.invitedAt || ""));

    res.json({ success: true, caretakers });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load caretakers." });
  }
};

// POST /api/caretakers — invite a caretaker by email. This always creates a
// "pending" record: there is no real email service in this project, and no
// Caretaker-side accept flow yet (deferred phase), so nothing ever moves a
// record to "active" today. The Owner UI simply shows the pending state.
const inviteCaretaker = async (req, res) => {
  try {
    const email = normalizeEmail((req.body || {}).email);
    if (!email || !isValidEmail(email)) {
      return res
        .status(400)
        .json({ success: false, message: "A valid email is required." });
    }

    // Filtered in JS (not a second Firestore .where) to match this codebase's
    // existing duplicate-check pattern (see farmController.createFarm) and
    // avoid requiring a composite index.
    const farmCaretakers = await caretakersCollection()
      .where("farmId", "==", req.farmId)
      .get();
    const duplicate = farmCaretakers.docs.some((doc) => doc.data().email === email);
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "An invitation for this email already exists on this farm.",
      });
    }

    const now = new Date();
    const ref = await caretakersCollection().add({
      farmId: req.farmId,
      ownerId: req.user.uid,
      email,
      status: "pending",
      farrowingAccess: false,
      invitedAt: now,
      joinedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const saved = await ref.get();
    res.status(201).json({ success: true, caretaker: serializeCaretaker(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to send invitation." });
  }
};

// POST /api/caretakers/:id/resend — bump invitedAt on a still-pending
// invitation. Farm-scoped.
const resendInvitation = async (req, res) => {
  try {
    const ref = caretakersCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Caretaker not found." });
    }
    if (snap.data().status !== "pending") {
      return res
        .status(409)
        .json({ success: false, message: "Only a pending invitation can be resent." });
    }

    const now = new Date();
    await ref.update({ invitedAt: now, updatedAt: now });
    const saved = await ref.get();
    res.json({ success: true, caretaker: serializeCaretaker(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to resend invitation." });
  }
};

// PATCH /api/caretakers/:id — update Owner-controlled fields. Only
// farrowingAccess is editable this phase (email/status are not). Farm-scoped.
const updateCaretaker = async (req, res) => {
  try {
    const ref = caretakersCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Caretaker not found." });
    }

    const body = req.body || {};
    const updates = { updatedAt: new Date() };
    if (typeof body.farrowingAccess === "boolean") {
      updates.farrowingAccess = body.farrowingAccess;
    }

    await ref.update(updates);
    const saved = await ref.get();
    res.json({ success: true, caretaker: serializeCaretaker(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update caretaker." });
  }
};

// DELETE /api/caretakers/:id — cancel a pending invitation, or remove an
// active caretaker (same underlying action; the Owner UI just labels it
// differently based on status). Any task assigned to this relationship is
// unassigned (never deleted), then the relationship record itself is
// deleted. Farm-scoped.
const removeCaretaker = async (req, res) => {
  try {
    const ref = caretakersCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Caretaker not found." });
    }

    const farmTasks = await tasksCollection()
      .where("farmId", "==", req.farmId)
      .get();
    const assigned = farmTasks.docs.filter((doc) => doc.data().assignedTo === req.params.id);
    await Promise.all(
      assigned.map((doc) => doc.ref.update({ assignedTo: null, updatedAt: new Date() }))
    );

    await ref.delete();
    res.json({ success: true, message: "Caretaker removed." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to remove caretaker." });
  }
};

module.exports = {
  listCaretakers,
  inviteCaretaker,
  resendInvitation,
  updateCaretaker,
  removeCaretaker,
  // exported for unit tests (pure functions — no Firestore call)
  normalizeEmail,
  isValidEmail,
  inFarm,
};
