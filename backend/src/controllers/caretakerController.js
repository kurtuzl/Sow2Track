const { logFirestoreError } = require("../utils/logFirestoreError");
const { db } = require("../config/firebase");

const caretakersCollection = () => db.collection("caretakers");
const tasksCollection = () => db.collection("tasks");
const sowsCollection = () => db.collection("sows");
const farmsCollection = () => db.collection("farms");
const notificationsCollection = () => db.collection("notifications");
const usersCollection = () => db.collection("users");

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

// Pure: true when [candidates] (every caretaker doc for an invited email,
// regardless of farm, as plain {status, farmId} objects) contains one that's
// already "active" on a DIFFERENT farm than [farmId] — the Owner's invite
// must then be blocked outright before it's ever created. This is the same
// Issue 9 one-farm-at-a-time rule `hasActiveElsewhere` already enforces at
// accept time (see acceptInvitationById/acceptInvitationByEmail below) —
// completing it here closes the gap where an Owner could still send (and the
// Caretaker would still see/be notified of) an invitation that Issue 9 would
// have refused the moment they tried to accept it anyway. A separate
// function rather than reusing `hasActiveElsewhere` directly: this one
// matches by email across farms (the invitee may have no account/caretakerUid
// yet), not by caretakerUid for one already-linked account. False when none
// match, including when the only active doc is on the SAME farm being
// invited to (that case is caught separately by inviteCaretaker's existing
// same-farm duplicate check). Exported for unit tests.
const isActiveOnAnotherFarm = (candidates, farmId) =>
  candidates.some((c) => c.status === "active" && c.farmId !== farmId);

// Shape returned to clients. `status` is "pending" | "active" | "declined"
// (accept/decline). `leaveRequest` (Phase 9) is `{ status: "pending",
// requestedAt }` while the caretaker has an outstanding request to leave the
// farm, or `null` otherwise — cleared by either Owner action (approve, which
// removes the whole relationship via the existing removeCaretaker, or
// decline) or by the caretaker cancelling it themselves.
// `name` is the caretaker's own account display name, resolved from
// `users/{caretakerUid}.displayName` for a linked (accepted) caretaker —
// falling back to `email` when not yet linked (pending invitations have no
// account to look up) or when that account has no displayName set. One extra
// read per caretaker with a caretakerUid; acceptable at this list size and
// avoids any schema/endpoint change (mirrors the existing
// `actingCaretakerName` fallback used for Phase 11's notification copy).
const serializeCaretaker = async (doc) => {
  const data = doc.data();
  let name = data.email;
  if (data.caretakerUid) {
    const userSnap = await usersCollection().doc(data.caretakerUid).get();
    name = (userSnap.exists && userSnap.data().displayName) || data.email;
  }
  return {
    id: doc.id,
    farmId: data.farmId ?? null,
    ownerId: data.ownerId,
    email: data.email,
    name,
    status: data.status || "pending",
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

    const caretakers = (await Promise.all(snapshot.docs.map(serializeCaretaker))).sort(
      (a, b) => (b.invitedAt || "").localeCompare(a.invitedAt || "")
    );

    res.json({ success: true, caretakers });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to load caretakers." });
  }
};

// "Name • fallback to email • fallback to role" for the INVITING Owner —
// same derivation as actingCaretakerName below, mirrored for the opposite
// role. Used only by the farmInvitation notification's `ownerName` field.
const actingOwnerName = (req) => req.userProfile?.displayName || req.userProfile?.email || "Owner";

// Phase 12 — Caretaker-directed farmInvitation notification, written once per
// invitation (a fresh invite, or a re-invite that resets a declined doc — see
// inviteCaretaker) by the Owner's own invite action. Pure — no Firestore
// access. Exported for unit tests.
const buildCaretakerInvitationNotification = (farmName, ownerName) => ({
  type: "farmInvitation",
  sowId: null,
  breedingId: null,
  taskId: null,
  healthAssessmentId: null,
  data: { farmName: farmName || "", ownerName: ownerName || "" },
});

// Firestore write for buildCaretakerInvitationNotification's payload.
// Referenced by the invitation's OWN caretakers/{id} doc id via the existing
// `caretakerId` field convention (see notificationController.js's
// upsertMyNotification) — never by email or farm name alone, since the same
// email can be invited to more than one farm, each getting its own,
// separately identifiable notification. Not idempotent by design (matches
// this file's other one-shot action-event notifications, see notifyOwner
// below): a re-invite after decline is a genuinely new invitation event and
// should notify again.
const notifyCaretakerOfInvitation = async (caretakerId, farmId, farmName, ownerName) => {
  const notification = buildCaretakerInvitationNotification(farmName, ownerName);
  await notificationsCollection().add({
    caretakerId,
    farmId,
    ...notification,
    read: false,
    readAt: null,
    createdAt: new Date(),
  });
};

// POST /api/caretakers — invite a caretaker by email. Always creates (or
// resets) a "pending" record and notifies the Caretaker of this specific
// invitation (Phase 12). There is still no real email service in this
// project; the in-app notification plus the Owner UI's own pending state are
// the only signal.
const inviteCaretaker = async (req, res) => {
  try {
    const email = normalizeEmail((req.body || {}).email);
    if (!email || !isValidEmail(email)) {
      return res
        .status(400)
        .json({ success: false, message: "A valid email is required." });
    }

    // A caretaker who is already ACTIVE on a different farm can't be invited
    // here at all — one caretaker is expected to work one farm at a time.
    // Checked by email across every farm (not just this one), separately from
    // the same-farm duplicate check below. `reason` is additive on the
    // response so clients that want to show this specific message can, while
    // older/other callers that only read `message` still get a correct,
    // human-readable string.
    const activeElsewhereSnap = await caretakersCollection()
      .where("email", "==", email)
      .where("status", "==", "active")
      .get();
    const candidates = activeElsewhereSnap.docs.map((doc) => doc.data());
    if (isActiveOnAnotherFarm(candidates, req.farmId)) {
      return res.status(409).json({
        success: false,
        message: "This person is already an active caretaker on another farm.",
        reason: "active-elsewhere",
      });
    }

    // Filtered in JS (not a second Firestore .where) to match this codebase's
    // existing duplicate-check pattern (see farmController.createFarm) and
    // avoid requiring a composite index.
    const farmCaretakers = await caretakersCollection()
      .where("farmId", "==", req.farmId)
      .get();
    const existing = farmCaretakers.docs.find((doc) => doc.data().email === email);
    // Issue 8 — a DECLINED invitation no longer blocks a fresh invite; only a
    // still-pending or already-active relationship does.
    if (existing && existing.data().status !== "declined") {
      return res.status(409).json({
        success: false,
        message: "An invitation for this email already exists on this farm.",
      });
    }

    const now = new Date();
    let ref;
    if (existing) {
      // Reset the SAME declined doc in place, rather than adding a parallel
      // one, so findMyLinkedCaretakerDoc (which already skips declined docs)
      // finds this fresh invitation immediately for a caller already linked
      // to it from the earlier, declined cycle.
      ref = existing.ref;
      await ref.update({
        status: "pending",
        invitedAt: now,
        joinedAt: null,
        updatedAt: now,
      });
    } else {
      ref = await caretakersCollection().add({
        farmId: req.farmId,
        ownerId: req.user.uid,
        email,
        status: "pending",
        invitedAt: now,
        joinedAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Phase 12 — notify the (possibly not-yet-registered) Caretaker of this
    // specific invitation. Never blocks the Owner's own response if it fails.
    try {
      const farmSnap = await farmsCollection().doc(req.farmId).get();
      const farmName = farmSnap.exists ? farmSnap.data().farmName ?? null : null;
      await notifyCaretakerOfInvitation(ref.id, req.farmId, farmName, actingOwnerName(req));
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    const saved = await ref.get();
    res.status(201).json({ success: true, caretaker: await serializeCaretaker(saved) });
  } catch (error) {
    logFirestoreError(error);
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
    res.json({ success: true, caretaker: await serializeCaretaker(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to resend invitation." });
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
    logFirestoreError(error);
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
    res.json({ success: true, caretaker: await serializeCaretaker(saved) });
  } catch (error) {
    logFirestoreError(error);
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
//
// `ownerName` is the same kind of addition, for the same reason: a Caretaker
// has no other way to resolve the farm owner's display name (there is no
// generic uid-lookup endpoint). Resolved from `users/{ownerId}.displayName`,
// falling back to the owner's email — mirrors `serializeCaretaker`'s own
// `name` resolution.
const serializeCaretakerForSelf = async (doc) => {
  const base = await serializeCaretaker(doc);
  const data = doc.data();
  let ownerName = null;
  if (data.ownerId) {
    const ownerSnap = await usersCollection().doc(data.ownerId).get();
    ownerName = ownerSnap.exists
      ? ownerSnap.data().displayName || ownerSnap.data().email || null
      : null;
  }
  if (!base.farmId) return { ...base, farmName: null, ownerName };
  const farmSnap = await farmsCollection().doc(base.farmId).get();
  return {
    ...base,
    farmName: farmSnap.exists ? farmSnap.data().farmName ?? null : null,
    ownerName,
  };
};

// ── Phase 11 — Owner-notify-on-Caretaker-action ─────────────────────────────
// One-shot action-event notifications for the Owner, written inline at the
// moment a Caretaker action commits — the inverse of the Caretaker-as-
// recipient notifications in notificationController.js. Not idempotent by
// design (no eventKey-as-doc-id dedup): unlike that file's reminder-style
// notifications, which are regenerated on every poll, these fire once per
// real action — a genuinely repeated action (e.g. a second invitation cycle)
// is a new, legitimate event that should notify again. `ownerId`/`farmId`
// always come from the caller's own already-resolved caretaker record —
// never a client-supplied value.

// Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
// data} notification payload for the Caretaker-action types this controller
// triggers. No Firestore access — unit-testable directly. Exported for
// tests only.
const buildOwnerNotification = (type, fields) => {
  const base = { sowId: null, breedingId: null, taskId: null, healthAssessmentId: null };
  switch (type) {
    case "caretakerJoined":
    case "invitationDeclined":
      return { type, ...base, data: { caretakerName: fields.caretakerName || "" } };
    case "caretakerLeaveRequested":
      return {
        type,
        ...base,
        data: {
          caretakerName: fields.caretakerName || "",
          assignedSowCount: fields.assignedSowCount ?? 0,
          activeTaskCount: fields.activeTaskCount ?? 0,
        },
      };
    default:
      return null;
  }
};

// Firestore write for buildOwnerNotification's payload. Always inserts a new
// document with an auto-generated id — see the "not idempotent by design"
// note above.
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

// "Name • fallback to email • fallback to role" — same derivation as
// breedingController.js's buildFarrowedBy, duplicated per this project's
// per-controller convention.
const actingCaretakerName = (req) =>
  req.userProfile?.displayName || req.userProfile?.email || "Caretaker";

// Pure: given every non-declined caretaker doc already linked to this uid
// (plain {status, invitedAt} objects, alongside whatever else the caller
// wants to carry through), picks which one getMyCaretakerRecord/
// requestLeaveFarm/cancelLeaveRequest (and the legacy no-id accept/decline)
// should treat as "the" record — the active one if present (at most one can
// ever be active, per the Issue 9 one-farm rule enforced in acceptInvitation/
// acceptInvitationById), else the most recently invited pending one.
// Declined docs must already be filtered out by the caller. Exported for
// unit tests.
const pickLinkedCaretaker = (docs) => {
  if (docs.length === 0) return null;
  const active = docs.find((d) => d.status === "active");
  if (active) return active;
  return [...docs].sort((a, b) => toMillis(b.invitedAt) - toMillis(a.invitedAt))[0];
};

// Pure: true when [others] (every OTHER caretaker doc already linked to this
// uid, as plain {status} objects, excluding the invitation currently being
// acted on) contains an active relationship — the Issue 9 one-farm rule:
// a Caretaker may not accept a new invitation while already active on
// another farm. Exported for unit tests.
const hasActiveElsewhere = (others) => others.some((c) => c.status === "active");

// Shared by getMyCaretakerRecord/acceptInvitation/declineInvitation/
// requestLeaveFarm/cancelLeaveRequest — the caller's own linked doc, or null.
// Declined docs are excluded (Issue 8: a declined relationship must never
// block or stand in for a fresh invitation); among the rest, the active one
// wins if present, otherwise the most recently invited pending one
// (pickLinkedCaretaker) — so a caller who is simultaneously active on one
// farm and pending on another always resolves to the active one here.
// Accept/decline never do the link-by-email fallback themselves: by the time
// either is reachable from the mobile UI, the caller has already loaded GET
// /me at least once, which performs the linking. Keeping accept/decline
// strict (linked-only) avoids silently attaching a new farm mid-accept/
// decline.
const findMyLinkedCaretakerDoc = async (uid) => {
  const linked = await caretakersCollection().where("caretakerUid", "==", uid).get();
  const candidates = linked.docs
    .filter((doc) => doc.data().status !== "declined")
    .map((doc) => ({ _doc: doc, status: doc.data().status, invitedAt: doc.data().invitedAt }));
  const picked = pickLinkedCaretaker(candidates);
  return picked ? picked._doc : null;
};

// Resolves the caretaker doc for ONE SPECIFIC invitation id, but only if it
// belongs to the caller — directly linked (caretakerUid === uid) or, for a
// not-yet-linked invitation, matching the caller's own profile email (the
// same opportunistic-link condition getMyCaretakerRecord already applies,
// duplicated here so a Caretaker who reaches a specific invitation via its
// notification before ever calling GET /me still gets linked). Returns null
// when the id does not exist OR does not belong to the caller — callers must
// respond 404 either way, so a Caretaker can never learn whether an
// invitation exists for someone else (Phase 12 requirement).
const findMyCaretakerDocById = async (req, id) => {
  const ref = caretakersCollection().doc(id);
  const snap = await ref.get();
  if (!snap.exists) return null;

  const data = snap.data();
  const uid = req.user.uid;
  if (data.caretakerUid === uid) return snap;

  if (!data.caretakerUid) {
    const email = normalizeEmail(req.userProfile?.email);
    if (email && data.email === email) {
      await ref.update({ caretakerUid: uid, updatedAt: new Date() });
      return ref.get();
    }
  }
  return null;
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
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to load your caretaker record." });
  }
};

// POST /api/caretakers/me/accept — the caller accepts their own pending
// invitation. Immediate: no further Owner confirmation step, matching the
// Figma flow. Requires GET /me to have already linked the record. Legacy
// self-service path, superseded for the mobile notification-tap flow by the
// id-scoped acceptInvitationById below (which is what the current client
// actually calls, since it can target one specific invitation among several).
// Kept working for any other caller of GET /me's "the" record.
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

    // Issue 9 — explicit one-farm-at-a-time rule: refuse if the caller is
    // already active on a different farm. Leaves both relationships
    // untouched (this invitation stays pending).
    const othersSnap = await caretakersCollection()
      .where("caretakerUid", "==", req.user.uid)
      .get();
    const others = othersSnap.docs
      .filter((d) => d.id !== doc.id)
      .map((d) => ({ status: d.data().status }));
    if (hasActiveElsewhere(others)) {
      return res.status(409).json({
        success: false,
        message:
          "You are already an active caretaker on another farm. Leave that farm before accepting a new invitation.",
      });
    }

    const now = new Date();
    await doc.ref.update({ status: "active", joinedAt: now, updatedAt: now });

    // Phase 11 — notify the Owner. Never blocks the caretaker's own accept
    // response if it fails.
    try {
      await notifyOwner(doc.data().ownerId, doc.data().farmId, "caretakerJoined", {
        caretakerName: actingCaretakerName(req),
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    const saved = await doc.ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to accept the invitation." });
  }
};

// POST /api/caretakers/me/decline — the caller declines their own pending
// invitation. The record is kept (marked "declined"), never deleted — it
// mirrors the Figma flow (Owner keeps a history; the caretaker "can only join
// later if the owner sends a new invitation"). Legacy self-service path,
// superseded for the mobile notification-tap flow by declineInvitationById
// below, which no longer signs the caller out (Phase 12 — a pending
// Caretaker now has a normal app shell to return to).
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

    // Phase 11 — notify the Owner. Never blocks the caretaker's own decline
    // response if it fails.
    try {
      await notifyOwner(doc.data().ownerId, doc.data().farmId, "invitationDeclined", {
        caretakerName: actingCaretakerName(req),
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    const saved = await doc.ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to decline the invitation." });
  }
};

// GET /api/caretakers/me/:id — a signed-in Caretaker looks up ONE SPECIFIC
// invitation/relationship by its own id. Phase 12: this is how the
// notification-tap flow resolves the LIVE current state of the exact
// invitation a farmInvitation notification refers to, rather than assuming
// it's whichever record getMyCaretakerRecord's own "pick one" logic would
// return — which, once a caller has more than one relationship, need not be
// the same invitation at all.
const getMyCaretakerRecordById = async (req, res) => {
  try {
    const doc = await findMyCaretakerDocById(req, req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Invitation not found." });
    }
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(doc) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to load the invitation." });
  }
};

// POST /api/caretakers/me/:id/accept — Phase 12. Same acceptance rules as
// acceptInvitation above (including the Issue 9 one-farm check), but scoped
// to one specific invitation id rather than "whichever record the caller's
// linked-doc lookup picks" — required once a caller can have more than one
// pending invitation open at once (see caretaker_notification_center_sheet
// tap-through). A non-pending invitation (already accepted/declined by the
// time this is reached — a stale notification) returns 409 rather than
// mutating anything, which is exactly the signal the mobile client uses to
// show the invitation's current state instead of re-running the action.
const acceptInvitationById = async (req, res) => {
  try {
    const doc = await findMyCaretakerDocById(req, req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Invitation not found." });
    }
    if (doc.data().status !== "pending") {
      return res
        .status(409)
        .json({ success: false, message: "This invitation is no longer pending." });
    }

    const othersSnap = await caretakersCollection()
      .where("caretakerUid", "==", req.user.uid)
      .get();
    const others = othersSnap.docs
      .filter((d) => d.id !== doc.id)
      .map((d) => ({ status: d.data().status }));
    if (hasActiveElsewhere(others)) {
      return res.status(409).json({
        success: false,
        message:
          "You are already an active caretaker on another farm. Leave that farm before accepting a new invitation.",
      });
    }

    const now = new Date();
    await doc.ref.update({ status: "active", joinedAt: now, updatedAt: now });

    try {
      await notifyOwner(doc.data().ownerId, doc.data().farmId, "caretakerJoined", {
        caretakerName: actingCaretakerName(req),
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    const saved = await doc.ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to accept the invitation." });
  }
};

// POST /api/caretakers/me/:id/decline — Phase 12. Same rules as
// declineInvitation above, scoped to one specific invitation id. Declining
// one pending invitation never touches any other relationship the caller may
// have (see caretaker_notification_center_sheet — multiple invitations stay
// independently accept/decline-able). Never signs the caller out: they
// already have a normal app shell to return to (Option A).
const declineInvitationById = async (req, res) => {
  try {
    const doc = await findMyCaretakerDocById(req, req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Invitation not found." });
    }
    if (doc.data().status !== "pending") {
      return res
        .status(409)
        .json({ success: false, message: "This invitation is no longer pending." });
    }

    const now = new Date();
    await doc.ref.update({ status: "declined", updatedAt: now });

    try {
      await notifyOwner(doc.data().ownerId, doc.data().farmId, "invitationDeclined", {
        caretakerName: actingCaretakerName(req),
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    const saved = await doc.ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    logFirestoreError(error);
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

    // Phase 11 — notify the Owner, including the same assigned-sow/active-
    // task counts the caller's own confirm dialog already showed them.
    // Mirrors removeCaretaker's existing "directly assigned" counting
    // convention below, not the fuller Phase 5 task-visibility scan — kept
    // simple and consistent with that established precedent. Never blocks
    // the caretaker's own request response if it fails.
    try {
      const farmSows = await sowsCollection().where("farmId", "==", doc.data().farmId).get();
      const assignedSowCount = farmSows.docs.filter(
        (s) => s.data().assignedTo === doc.id
      ).length;
      const farmTasks = await tasksCollection().where("farmId", "==", doc.data().farmId).get();
      const activeTaskCount = farmTasks.docs.filter(
        (t) => t.data().assignedTo === doc.id && !t.data().completed
      ).length;

      await notifyOwner(doc.data().ownerId, doc.data().farmId, "caretakerLeaveRequested", {
        caretakerName: actingCaretakerName(req),
        assignedSowCount,
        activeTaskCount,
      });
    } catch (notifyError) {
      logFirestoreError(notifyError);
    }

    const saved = await doc.ref.get();
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    logFirestoreError(error);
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
    logFirestoreError(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to cancel the leave request." });
  }
};

module.exports = {
  listCaretakers,
  inviteCaretaker,
  resendInvitation,
  removeCaretaker,
  declineLeaveRequest,
  getMyCaretakerRecord,
  acceptInvitation,
  declineInvitation,
  getMyCaretakerRecordById,
  acceptInvitationById,
  declineInvitationById,
  requestLeaveFarm,
  cancelLeaveRequest,
  // exported for unit tests (pure functions — no Firestore call)
  normalizeEmail,
  isValidEmail,
  inFarm,
  pickUnlinkedCaretaker,
  pickLinkedCaretaker,
  hasActiveElsewhere,
  isActiveOnAnotherFarm,
  buildOwnerNotification,
  buildCaretakerInvitationNotification,
};
