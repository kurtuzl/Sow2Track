const { db } = require("../config/firebase");

const caretakersCollection = () => db.collection("caretakers");
const tasksCollection = () => db.collection("tasks");
const sowsCollection = () => db.collection("sows");
const farmsCollection = () => db.collection("farms");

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

// Firestore Timestamp, plain Date, or already-a-number — used only for
// deterministic ordering, never persisted.
const toMillis = (value) => {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return Number(value) || 0;
};

// Pure: given every caretaker doc matching a Caretaker's invited email
// (plain {..., caretakerUid} objects), picks which one a not-yet-linked
// account should attach to — the most recently invited among those with no
// caretakerUid yet, or null if every match is already linked to someone else.
// The same email being invited to more than one farm is already possible
// today; this deliberately does not try to solve multi-farm disambiguation
// (out of scope) beyond picking a single deterministic winner.
const pickUnlinkedCaretaker = (candidates) => {
  const unlinked = candidates.filter((c) => !c.caretakerUid);
  if (unlinked.length === 0) return null;
  return unlinked.sort((a, b) => toMillis(b.invitedAt) - toMillis(a.invitedAt))[0];
};

// Shape returned to clients. `status` is "pending" | "active" | "declined"
// (accept/decline). `leaveRequest` (Phase 9) is `{ status: "pending",
// requestedAt }` while the caretaker has an outstanding request to leave the
// farm, or `null` otherwise — cleared by either Owner action (approve, which
// removes the whole relationship via the existing removeCaretaker, or
// decline) or by the caretaker cancelling it themselves.
const serializeCaretaker = (doc) => {
  const data = doc.data();
  return {
    id: doc.id,
    farmId: data.farmId ?? null,
    ownerId: data.ownerId,
    email: data.email,
    status: data.status || "pending",
    farrowingAccess: Boolean(data.farrowingAccess),
    leaveRequest: data.leaveRequest
      ? {
          status: data.leaveRequest.status,
          requestedAt: toISO(data.leaveRequest.requestedAt),
        }
      : null,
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
// differently based on status). Any task or sow assigned to this
// relationship is unassigned (never deleted), then the relationship record
// itself is deleted. Farm-scoped.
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
    const assignedTasks = farmTasks.docs.filter((doc) => doc.data().assignedTo === req.params.id);

    const farmSows = await sowsCollection()
      .where("farmId", "==", req.farmId)
      .get();
    const assignedSows = farmSows.docs.filter((doc) => doc.data().assignedTo === req.params.id);

    await Promise.all([
      ...assignedTasks.map((doc) => doc.ref.update({ assignedTo: null, updatedAt: new Date() })),
      ...assignedSows.map((doc) => doc.ref.update({ assignedTo: null, updatedAt: new Date() })),
    ]);

    await ref.delete();
    res.json({ success: true, message: "Caretaker removed." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to remove caretaker." });
  }
};

// POST /api/caretakers/:id/leave/decline — Phase 9. Owner declines a pending
// leave request: the request is cleared and the caretaker remains active.
// Farm-scoped, same as every other Owner-side caretaker action. Approving a
// request is deliberately NOT a separate endpoint — it reuses the existing
// DELETE /api/caretakers/:id (removeCaretaker) above, which already
// unassigns every task/sow and removes the relationship, a superset of what
// "leaving" requires.
const declineLeaveRequest = async (req, res) => {
  try {
    const ref = caretakersCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || !inFarm(snap.data(), req)) {
      return res.status(404).json({ success: false, message: "Caretaker not found." });
    }
    if (snap.data().leaveRequest?.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "There is no pending leave request to decline.",
      });
    }

    await ref.update({ leaveRequest: null, updatedAt: new Date() });
    const saved = await ref.get();
    res.json({ success: true, caretaker: serializeCaretaker(saved) });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to decline the leave request." });
  }
};

// GET /api/caretakers/me — a signed-in Caretaker looks up their own
// relationship record(s), independent of farm resolution (their farm comes
// FROM this record, not the other way around — there is no Owner-style
// resolveFarm for a Caretaker yet, and this phase does not add one). Not
// farm-scoped by `req.farmId` — a Caretaker has none until this resolves.
//
// First checks for an already-linked record (fast path for repeat calls).
// If none, matches by the caller's own profile email and links the most
// recently invited unlinked match, so a later app open finds it instantly via
// the fast path even if the profile's denormalised email later drifts.
//
// Read-only detection only — no accept/decline/status change here. That is
// the next, deferred phase; this just makes "do I have an invitation, and
// which farm is it for" answerable.
// Self-service responses only (getMyCaretakerRecord/accept/decline) also
// include the farm's display name — a Caretaker has no other way to see it,
// since the /api/farms routes stay Owner-only. This is one extra read on the
// caller's own behalf, not a new client-facing farms endpoint.
const serializeCaretakerForSelf = async (doc) => {
  const base = serializeCaretaker(doc);
  if (!base.farmId) return { ...base, farmName: null };
  const farmSnap = await farmsCollection().doc(base.farmId).get();
  return { ...base, farmName: farmSnap.exists ? farmSnap.data().farmName ?? null : null };
};

// Shared by getMyCaretakerRecord/acceptInvitation/declineInvitation — the
// caller's own linked doc, or null. Accept/decline never do the
// link-by-email fallback themselves: by the time either is reachable from the
// mobile UI, the caller has already loaded GET /me at least once, which
// performs the linking. Keeping accept/decline strict (linked-only) avoids
// silently attaching a new farm mid-accept/decline.
const findMyLinkedCaretakerDoc = async (uid) => {
  const linked = await caretakersCollection().where("caretakerUid", "==", uid).get();
  return linked.empty ? null : linked.docs[0];
};

const getMyCaretakerRecord = async (req, res) => {
  try {
    const uid = req.user.uid;

    const linked = await findMyLinkedCaretakerDoc(uid);
    if (linked) {
      return res.json({ success: true, caretaker: await serializeCaretakerForSelf(linked) });
    }

    const email = normalizeEmail(req.userProfile?.email);
    if (!email) {
      return res
        .status(404)
        .json({ success: false, message: "No caretaker invitation found for this account." });
    }

    const byEmail = await caretakersCollection().where("email", "==", email).get();
    const candidates = byEmail.docs.map((doc) => ({ _doc: doc, ...doc.data() }));
    const picked = pickUnlinkedCaretaker(candidates);

    if (!picked) {
      return res
        .status(404)
        .json({ success: false, message: "No caretaker invitation found for this account." });
    }

    const ref = picked._doc.ref;
    await ref.update({ caretakerUid: uid, updatedAt: new Date() });
    const saved = await ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load your caretaker record." });
  }
};

// POST /api/caretakers/me/accept — the caller accepts their own pending
// invitation. Immediate: no further Owner confirmation step, matching the
// Figma flow. Requires GET /me to have already linked the record.
const acceptInvitation = async (req, res) => {
  try {
    const doc = await findMyLinkedCaretakerDoc(req.user.uid);
    if (!doc) {
      return res
        .status(404)
        .json({ success: false, message: "No caretaker invitation found for this account." });
    }
    if (doc.data().status !== "pending") {
      return res
        .status(409)
        .json({ success: false, message: "This invitation is no longer pending." });
    }

    const now = new Date();
    await doc.ref.update({ status: "active", joinedAt: now, updatedAt: now });
    const saved = await doc.ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to accept the invitation." });
  }
};

// POST /api/caretakers/me/decline — the caller declines their own pending
// invitation. The record is kept (marked "declined"), never deleted — it
// mirrors the Figma flow (Owner keeps a history; the caretaker "can only join
// later if the owner sends a new invitation"). The mobile client signs the
// caller out immediately after this succeeds, matching the Figma prototype.
const declineInvitation = async (req, res) => {
  try {
    const doc = await findMyLinkedCaretakerDoc(req.user.uid);
    if (!doc) {
      return res
        .status(404)
        .json({ success: false, message: "No caretaker invitation found for this account." });
    }
    if (doc.data().status !== "pending") {
      return res
        .status(409)
        .json({ success: false, message: "This invitation is no longer pending." });
    }

    const now = new Date();
    await doc.ref.update({ status: "declined", updatedAt: now });
    const saved = await doc.ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to decline the invitation." });
  }
};

// POST /api/caretakers/me/leave — Phase 9. The caller requests to leave
// their own active farm. Only sets a pending leaveRequest on their own
// record — it never removes them itself; the Owner must act (approve, via
// the existing removeCaretaker, or decline, via declineLeaveRequest) before
// anything else changes. Only an active caretaker (not pending/declined) may
// request to leave, and only one request may be pending at a time.
const requestLeaveFarm = async (req, res) => {
  try {
    const doc = await findMyLinkedCaretakerDoc(req.user.uid);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "No caretaker relationship found for this account.",
      });
    }
    if (doc.data().status !== "active") {
      return res.status(409).json({
        success: false,
        message: "Only an active caretaker can request to leave the farm.",
      });
    }
    if (doc.data().leaveRequest?.status === "pending") {
      return res.status(409).json({
        success: false,
        message: "A leave request is already pending.",
      });
    }

    const now = new Date();
    await doc.ref.update({
      leaveRequest: { status: "pending", requestedAt: now },
      updatedAt: now,
    });
    const saved = await doc.ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to request to leave the farm." });
  }
};

// DELETE /api/caretakers/me/leave — Phase 9. The caller cancels their own
// pending leave request. They remain an active caretaker on the farm.
const cancelLeaveRequest = async (req, res) => {
  try {
    const doc = await findMyLinkedCaretakerDoc(req.user.uid);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "No caretaker relationship found for this account.",
      });
    }
    if (doc.data().leaveRequest?.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "There is no pending leave request to cancel.",
      });
    }

    const now = new Date();
    await doc.ref.update({ leaveRequest: null, updatedAt: now });
    const saved = await doc.ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to cancel the leave request." });
  }
};

module.exports = {
  listCaretakers,
  inviteCaretaker,
  resendInvitation,
  updateCaretaker,
  removeCaretaker,
  declineLeaveRequest,
  getMyCaretakerRecord,
  acceptInvitation,
  declineInvitation,
  requestLeaveFarm,
  cancelLeaveRequest,
  // exported for unit tests (pure functions — no Firestore call)
  normalizeEmail,
  isValidEmail,
  inFarm,
  pickUnlinkedCaretaker,
};
