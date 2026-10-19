const { pool } = require("../config/postgres");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

const isValidEmail = (email) => EMAIL_RE.test(email);

const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

// A caretaker row belongs to the request's active farm.
const inFarm = (row, req) =>
  Boolean(row) && row.farm_id === req.farmId && row.owner_id === req.user.uid;

// Runs `fn(client)` inside BEGIN/COMMIT, rolling back and rethrowing on any
// failure. Used by removeCaretaker, the one handler here that changes more
// than one PostgreSQL row.
const withTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// Date | null | number-ish -> epoch ms, used only for deterministic
// ordering, never persisted. PostgreSQL's TIMESTAMPTZ columns come back as
// JS Date objects, which the `instanceof Date` branch already handles; the
// other branches are kept for the pure functions' own unit tests, which
// exercise this with plain numbers and Firestore-Timestamp-shaped objects.
const toMillis = (value) => {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return Number(value) || 0;
};

// Pure: given every caretaker row matching a Caretaker's invited email (plain
// {..., caretakerUid} objects), picks which one a not-yet-linked account
// should attach to — the most recently invited among those with no
// caretakerUid yet, or null if every match is already linked to someone else.
// Storage-agnostic — callers build these plain objects from whichever rows
// they fetched. Exported for unit tests.
const pickUnlinkedCaretaker = (candidates) => {
  const unlinked = candidates.filter((c) => !c.caretakerUid);
  if (unlinked.length === 0) return null;
  return unlinked.sort((a, b) => toMillis(b.invitedAt) - toMillis(a.invitedAt))[0];
};

// Pure: true when [candidates] (every caretaker row for an invited email,
// regardless of farm, as plain {status, farmId} objects) contains one that's
// already "active" on a DIFFERENT farm than [farmId] — the Issue 9
// one-farm-at-a-time rule, enforced here at invite time (see inviteCaretaker)
// as well as at accept time (hasActiveElsewhere below). Exported for tests.
const isActiveOnAnotherFarm = (candidates, farmId) =>
  candidates.some((c) => c.status === "active" && c.farmId !== farmId);

// Shape returned to clients. `status` is "pending" | "active" | "declined".
// `leaveRequest` is `{ status: "pending", requestedAt }` while the caretaker
// has an outstanding request to leave the farm, or null otherwise.
// `name` is the caretaker's own account display name, resolved from
// PostgreSQL's users.display_name for a linked (accepted) caretaker —
// falling back to `email` when not yet linked or unset.
// `assignedSows` is an optional pre-fetched array of {id, tagId} (see
// listCaretakers below, which fetches every farm sow once and groups by
// assigned_to rather than querying per caretaker) — omitted entirely
// (undefined) when a caller doesn't need it, so single-caretaker action
// responses (invite/remove/etc.) stay exactly as small as before.
const serializeCaretaker = async (row, assignedSows, verifiedByUid) => {
  let name = row.email;
  let loginEmail = null;
  let phone = null;
  if (row.caretaker_uid) {
    const { rows: userRows } = await pool.query(
      `SELECT display_name, email, phone FROM users WHERE uid = $1`,
      [row.caretaker_uid]
    );
    name = userRows[0]?.display_name || row.email;
    loginEmail = userRows[0]?.email || null;
    phone = userRows[0]?.phone || null;
  }
  return {
    id: row.id,
    farmId: row.farm_id ?? null,
    ownerId: row.owner_id,
    email: row.email,
    // The email they log in with (may differ from the invited one if they
    // changed it), and whether it's verified — for the Owner's "Send reset
    // link" (null: not joined yet / unknown).
    loginEmail,
    // Their phone, if they added one (contact only).
    phone,
    ...(verifiedByUid ? { emailVerified: verifiedByUid.get(row.caretaker_uid) ?? null } : {}),
    name,
    status: row.status || "pending",
    // No farrowing-permission flag anymore: assigning a sow makes this
    // caretaker responsible for its gestation and farrowing (see
    // utils/caretakerAccess.js). caretakers.can_record_farrowing is left in
    // the schema, unread.
    ...(assignedSows !== undefined ? { assignedSows } : {}),
    // Care Planning (Responsibilities): may also plan, change and remove
    // vaccination / medication / practice care for assigned sows.
    canManageCare: row.can_manage_care === true,
    // May Confirm / mark Unsuccessful on their own sows (the Owner's switch).
    canDecidePregnancy: row.can_decide_pregnancy === true,
    leaveRequest: row.leave_request_status
      ? { status: row.leave_request_status, requestedAt: toISO(row.leave_request_at) }
      : null,
    invitedAt: toISO(row.invited_at),
    joinedAt: toISO(row.joined_at),
    createdAt: toISO(row.created_at),
  };
};

// Firebase Auth (loaded only when used — never in tests).
const firebaseAuth = () => require("../config/firebase").auth;

/** uid → whether their login email is verified (Firebase). Unknown on any
 *  error — never blocks the list. */
const emailVerifiedOf = async (uids) => {
  const out = new Map();
  if (uids.length === 0 || process.env.NODE_TEST_CONTEXT) return out;
  try {
    for (let i = 0; i < uids.length; i += 100) {
      const { users } = await firebaseAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
      for (const u of users) out.set(u.uid, u.emailVerified === true);
    }
  } catch (error) {
    console.error("emailVerifiedOf:", error.message || error);
  }
  return out;
};

/** Removed from the farm: signed out on every phone (within the hour, when
 *  their sign-in next refreshes) and no more push pop-ups. Best-effort. */
const signOutEverywhere = async (uid) => {
  try {
    await pool.query(`DELETE FROM push_tokens WHERE user_uid = $1`, [uid]);
  } catch (error) {
    console.error("signOutEverywhere (push):", error.message || error);
  }
  if (process.env.NODE_TEST_CONTEXT) return;
  try {
    await firebaseAuth().revokeRefreshTokens(uid);
  } catch (error) {
    console.error("signOutEverywhere (auth):", error.message || error);
  }
};

// GET /api/caretakers — every caretaker relationship on the request's active
// farm. Newest invitation first. Each caretaker is annotated with its
// currently assigned sows (id/tagId only — not the full sow record) so Web/
// Mobile no longer have to reconstruct "which sows does this caretaker have"
// by cross-referencing the entire farm's sow list client-side.
const listCaretakers = async (req, res) => {
  try {
    const [{ rows }, { rows: sowRows }] = await Promise.all([
      pool.query(`SELECT * FROM caretakers WHERE farm_id = $1`, [req.farmId]),
      pool.query(`SELECT id, tag_id, assigned_to FROM sows WHERE farm_id = $1 AND assigned_to IS NOT NULL`, [
        req.farmId,
      ]),
    ]);

    const sowsByCaretaker = new Map();
    for (const sow of sowRows) {
      const list = sowsByCaretaker.get(sow.assigned_to) || [];
      list.push({ id: sow.id, tagId: sow.tag_id });
      sowsByCaretaker.set(sow.assigned_to, list);
    }

    const verifiedByUid = await emailVerifiedOf(rows.map((r) => r.caretaker_uid).filter(Boolean));
    const caretakers = (
      await Promise.all(rows.map((row) => serializeCaretaker(row, sowsByCaretaker.get(row.id) || [], verifiedByUid)))
    ).sort((a, b) => (b.invitedAt || "").localeCompare(a.invitedAt || ""));
    res.json({ success: true, caretakers });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load caretakers." });
  }
};

// "Name • fallback to email • fallback to role" for the INVITING Owner.
const actingOwnerName = (req) => req.userProfile?.displayName || req.userProfile?.email || "Owner";

// Caretaker-directed farmInvitation notification payload. Pure — no database
// access. Exported for unit tests.
const buildCaretakerInvitationNotification = (farmName, ownerName) => ({
  type: "farmInvitation",
  sowId: null,
  breedingId: null,
  taskId: null,
  healthAssessmentId: null,
  data: { farmName: farmName || "", ownerName: ownerName || "" },
});

// PostgreSQL write for buildCaretakerInvitationNotification's payload. No
// event_key: not idempotent by design — a re-invite after decline is a
// genuinely new invitation event and should notify again.
const notifyCaretakerOfInvitation = async (caretakerId, farmId, farmName, ownerName) => {
  const notification = buildCaretakerInvitationNotification(farmName, ownerName);
  await pool.query(
    `INSERT INTO notifications (type, farm_id, caretaker_id, sow_id, breeding_id, task_id, health_assessment_id, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      notification.type,
      farmId,
      caretakerId,
      notification.sowId ?? null,
      notification.breedingId ?? null,
      notification.taskId ?? null,
      notification.healthAssessmentId ?? null,
      JSON.stringify(notification.data ?? {}),
    ]
  );
};

// POST /api/caretakers — invite a caretaker by email. Always creates (or
// resets) a "pending" record and notifies the Caretaker of this specific
// invitation.
const inviteCaretaker = async (req, res) => {
  try {
    const email = normalizeEmail((req.body || {}).email);
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "A valid email is required." });
    }

    // A caretaker who is already ACTIVE on a different farm can't be invited
    // here at all. Checked by email across every farm, separately from the
    // same-farm duplicate check below.
    const { rows: activeElsewhereRows } = await pool.query(
      `SELECT status, farm_id FROM caretakers WHERE email = $1 AND status = 'active'`,
      [email]
    );
    const candidates = activeElsewhereRows.map((r) => ({ status: r.status, farmId: r.farm_id }));
    if (isActiveOnAnotherFarm(candidates, req.farmId)) {
      return res.status(409).json({
        success: false,
        message: "This person is already an active caretaker on another farm.",
        reason: "active-elsewhere",
      });
    }

    const { rows: existingRows } = await pool.query(
      `SELECT * FROM caretakers WHERE farm_id = $1 AND email = $2 LIMIT 1`,
      [req.farmId, email]
    );
    const existing = existingRows[0] || null;
    // Issue 8 — a DECLINED invitation no longer blocks a fresh invite; only a
    // still-pending or already-active relationship does.
    if (existing && existing.status !== "declined") {
      return res.status(409).json({
        success: false,
        message: "An invitation for this email already exists on this farm.",
      });
    }

    let caretakerRow;
    if (existing) {
      // Reset the SAME declined row in place, rather than inserting a
      // parallel one, so findMyLinkedCaretakerDoc (which already skips
      // declined rows) finds this fresh invitation immediately for a caller
      // already linked to it from the earlier, declined cycle.
      const { rows } = await pool.query(
        `UPDATE caretakers SET status = 'pending', invited_at = now(), joined_at = NULL, updated_at = now()
         WHERE id = $1 RETURNING *`,
        [existing.id]
      );
      caretakerRow = rows[0];
    } else {
      const { rows } = await pool.query(
        `INSERT INTO caretakers (farm_id, owner_id, email, status, invited_at, joined_at)
         VALUES ($1, $2, $3, 'pending', now(), NULL)
         RETURNING *`,
        [req.farmId, req.user.uid, email]
      );
      caretakerRow = rows[0];
    }

    // Notify the (possibly not-yet-registered) Caretaker of this specific
    // invitation. Never blocks the Owner's own response if it fails.
    try {
      const { rows: farmRows } = await pool.query(`SELECT farm_name FROM farms WHERE id = $1`, [req.farmId]);
      const farmName = farmRows[0]?.farm_name ?? null;
      await notifyCaretakerOfInvitation(caretakerRow.id, req.farmId, farmName, actingOwnerName(req));
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.status(201).json({ success: true, caretaker: await serializeCaretaker(caretakerRow) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to send invitation." });
  }
};

// POST /api/caretakers/:id/resend — bump invitedAt on a still-pending
// invitation. Farm-scoped. Also re-fires the SAME farmInvitation notification
// inviteCaretaker sends on a fresh invite — a resend is a genuinely new
// invitation event, not a duplicate (no event_key; see
// notifyCaretakerOfInvitation's own comment). Does not create a new
// notification type.
const resendInvitation = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM caretakers WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Caretaker not found." });
    }
    if (current.status !== "pending") {
      return res.status(409).json({ success: false, message: "Only a pending invitation can be resent." });
    }

    const { rows: updatedRows } = await pool.query(
      `UPDATE caretakers SET invited_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    const saved = updatedRows[0];

    try {
      const { rows: farmRows } = await pool.query(`SELECT farm_name FROM farms WHERE id = $1`, [req.farmId]);
      const farmName = farmRows[0]?.farm_name ?? null;
      await notifyCaretakerOfInvitation(saved.id, req.farmId, farmName, actingOwnerName(req));
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.json({ success: true, caretaker: await serializeCaretaker(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to resend invitation." });
  }
};

// PATCH /api/caretakers/:id/care-permission — Owner-only. Turns a
// caretaker's Care Planning on or off ({ canManageCare: boolean }) and tells
// them (carePlanningChanged). Off, they still mark planned care done and
// record care they gave; on, they can also plan, change and remove care for
// their assigned sows.
const setCarePermission = async (req, res) => {
  try {
    const value = req.body?.canManageCare;
    if (typeof value !== "boolean") {
      return res.status(400).json({ success: false, message: "canManageCare must be true or false." });
    }
    const { rows } = await pool.query(`SELECT * FROM caretakers WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Caretaker not found." });
    }
    if (current.status !== "active") {
      return res.status(409).json({ success: false, message: "Only an active caretaker can be given Care Planning." });
    }
    const { rows: updatedRows } = await pool.query(
      `UPDATE caretakers SET can_manage_care = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [value, req.params.id]
    );
    const saved = updatedRows[0];
    if (current.can_manage_care !== value) {
      try {
        await pool.query(
          `INSERT INTO notifications (type, farm_id, caretaker_id, data) VALUES ($1, $2, $3, $4)`,
          ["carePlanningChanged", saved.farm_id, saved.id, JSON.stringify({ allowed: value })]
        );
      } catch (notifyError) {
        console.error(notifyError);
      }
    }
    res.json({ success: true, caretaker: await serializeCaretaker(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update Care Planning." });
  }
};

// PATCH /api/caretakers/:id/pregnancy-permission — Owner-only. Lets a
// caretaker Confirm / mark Unsuccessful on their own sows ({ canDecidePregnancy:
// boolean }) and tells them (pregnancyDecisionChanged). Off by default; they
// can always record heat checks.
const setPregnancyPermission = async (req, res) => {
  try {
    const value = req.body?.canDecidePregnancy;
    if (typeof value !== "boolean") {
      return res.status(400).json({ success: false, message: "canDecidePregnancy must be true or false." });
    }
    const { rows } = await pool.query(`SELECT * FROM caretakers WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Caretaker not found." });
    }
    if (current.status !== "active") {
      return res.status(409).json({ success: false, message: "Only an active caretaker can be allowed to decide pregnancies." });
    }
    const { rows: updatedRows } = await pool.query(
      `UPDATE caretakers SET can_decide_pregnancy = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [value, req.params.id]
    );
    const saved = updatedRows[0];
    if (current.can_decide_pregnancy !== value) {
      try {
        await pool.query(
          `INSERT INTO notifications (type, farm_id, caretaker_id, data) VALUES ($1, $2, $3, $4)`,
          ["pregnancyDecisionChanged", saved.farm_id, saved.id, JSON.stringify({ allowed: value })]
        );
      } catch (notifyError) {
        console.error(notifyError);
      }
    }
    res.json({ success: true, caretaker: await serializeCaretaker(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update the pregnancy permission." });
  }
};

// ── Owner-removes-caretaker-notifies-caretaker ───────────────────────────
// One-shot notification for the Caretaker whose farm access was just
// removed — fires for BOTH ways this endpoint is reached: the Owner
// approving a pending leave request, or the Owner removing them outright.
// Addressed by recipient_uid, never caretaker_id: by the time this fires,
// the caretakers row it's about has already been deleted (see
// removeCaretaker below), so there is no live caretaker_id to attach it to —
// recipient_uid (the removed Caretaker's own verified Firebase uid, read
// from the row BEFORE it was deleted) is what lets
// GET /api/notifications/mine still find it afterward. See
// notifications.recipient_uid's own schema comment.

/** Pure: builds the {type, data} payload for a farm-access-removed event.
 *  Exported for tests. */
const buildRemovedFromFarmNotification = (farmName, reason) => ({
  type: "removedFromFarm",
  sowId: null,
  breedingId: null,
  taskId: null,
  healthAssessmentId: null,
  data: { farmName: farmName || "", reason: reason || "removedByOwner" },
});

const notifyRemovedCaretaker = async (caretakerUid, farmId, farmName, reason) => {
  const notification = buildRemovedFromFarmNotification(farmName, reason);
  await pool.query(
    `INSERT INTO notifications (type, farm_id, caretaker_id, recipient_uid, sow_id, breeding_id, task_id, health_assessment_id, data)
     VALUES ($1, $2, NULL, $3, $4, $5, $6, $7, $8)`,
    [
      notification.type,
      farmId,
      caretakerUid,
      notification.sowId,
      notification.breedingId,
      notification.taskId,
      notification.healthAssessmentId,
      JSON.stringify(notification.data),
    ]
  );
};

// DELETE /api/caretakers/:id — cancel a pending invitation, or remove an
// active caretaker. Any task or (old) sow assignment of this relationship is
// unassigned (never deleted), the pregnancies they were picked to farrow come
// back to the Owner, then the relationship record itself is deleted — all in
// one transaction. (The schema's
// ON DELETE SET NULL on sows.assigned_to/tasks.assigned_to would achieve the
// same unassignment automatically once the DELETE runs; done explicitly here
// instead, in the same transaction, so it's visible in this code rather than
// depending on a reader already knowing the schema's cascade behavior.)
// Farm-scoped. This endpoint is reached both for a leave-request approval
// (current.leave_request_status === "pending") and a direct removal — either
// way, the Caretaker is notified once the removal commits (see
// notifyRemovedCaretaker above). Never fires for a merely-cancelled pending
// INVITATION (caretaker_uid is still null then — no linked account exists to
// notify).
const removeCaretaker = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM caretakers WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Caretaker not found." });
    }

    const wasLeaveApproval = current.leave_request_status === "pending";
    const caretakerUid = current.caretaker_uid;
    const farmId = current.farm_id;

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE sows SET assigned_to = NULL, updated_at = now() WHERE farm_id = $1 AND assigned_to = $2`,
        [req.farmId, req.params.id]
      );
      await client.query(
        `UPDATE tasks SET assigned_to = NULL, updated_at = now() WHERE farm_id = $1 AND assigned_to = $2`,
        [req.farmId, req.params.id]
      );
      // The pregnancies the Owner picked them to farrow come back to the Owner.
      await client.query(
        `UPDATE breedings SET farrowing_caretaker_id = NULL, updated_at = now()
         WHERE farm_id = $1 AND farrowing_caretaker_id = $2 AND NOT completed`,
        [req.farmId, req.params.id]
      );
      await client.query(`DELETE FROM caretakers WHERE id = $1`, [req.params.id]);
    });

    if (caretakerUid) {
      await signOutEverywhere(caretakerUid);
      try {
        const { rows: farmRows } = await pool.query(`SELECT farm_name FROM farms WHERE id = $1`, [farmId]);
        const farmName = farmRows[0]?.farm_name ?? null;
        await notifyRemovedCaretaker(
          caretakerUid,
          farmId,
          farmName,
          wasLeaveApproval ? "leaveApproved" : "removedByOwner"
        );
      } catch (notifyError) {
        console.error(notifyError);
      }
    }

    res.json({ success: true, message: "Caretaker removed." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to remove caretaker." });
  }
};

// ── Owner-declines-leave-request-notifies-Caretaker ──────────────────────
// One-shot action-event notification for the Caretaker whose leave request
// was declined. No sowId/taskId/healthAssessmentId — this is about the
// caretaker/farm relationship itself, not a specific record; farmId is
// already carried by every notification row regardless (see notifyCaretaker
// below), so nothing further is needed in `data`.

/** Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
 *  data} notification payload for a declined leave request. Exported for
 *  tests. */
const buildCaretakerNotification = (type) => {
  if (type !== "leaveRequestDeclined") return null;
  return { type, sowId: null, breedingId: null, taskId: null, healthAssessmentId: null, data: {} };
};

const notifyCaretaker = async (caretakerId, farmId, type) => {
  const notification = buildCaretakerNotification(type);
  if (!notification) return;
  await pool.query(
    `INSERT INTO notifications (type, farm_id, caretaker_id, sow_id, breeding_id, task_id, health_assessment_id, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      notification.type,
      farmId,
      caretakerId,
      notification.sowId,
      notification.breedingId,
      notification.taskId,
      notification.healthAssessmentId,
      JSON.stringify(notification.data),
    ]
  );
};

// POST /api/caretakers/:id/leave/decline — Owner declines a pending leave
// request: the request is cleared and the caretaker remains active.
// Farm-scoped. Approving a request is deliberately NOT a separate endpoint —
// it reuses DELETE /api/caretakers/:id (removeCaretaker) above.
const declineLeaveRequest = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM caretakers WHERE id = $1`, [req.params.id]);
    const current = rows[0];
    if (!current || !inFarm(current, req)) {
      return res.status(404).json({ success: false, message: "Caretaker not found." });
    }
    if (current.leave_request_status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "There is no pending leave request to decline.",
      });
    }

    const { rows: updatedRows } = await pool.query(
      `UPDATE caretakers SET leave_request_status = NULL, leave_request_at = NULL, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    const saved = updatedRows[0];

    try {
      await notifyCaretaker(saved.id, saved.farm_id, "leaveRequestDeclined");
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.json({ success: true, caretaker: await serializeCaretaker(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to decline the leave request." });
  }
};

// GET /api/caretakers/me — a signed-in Caretaker looks up their own
// relationship record(s). Not farm-scoped by req.farmId — a Caretaker has
// none until this resolves. First checks for an already-linked record; if
// none, matches by the caller's own profile email and links the most
// recently invited unlinked match.
const serializeCaretakerForSelf = async (row) => {
  const base = await serializeCaretaker(row);
  let ownerName = null;
  if (row.owner_id) {
    const { rows: ownerRows } = await pool.query(
      `SELECT display_name, email FROM users WHERE uid = $1`,
      [row.owner_id]
    );
    ownerName = ownerRows[0] ? ownerRows[0].display_name || ownerRows[0].email || null : null;
  }
  if (!base.farmId) return { ...base, farmName: null, ownerName };

  // farms are already PostgreSQL (farmController.js/farmContext.js).
  const { rows: farmRows } = await pool.query(`SELECT farm_name FROM farms WHERE id = $1`, [base.farmId]);
  return {
    ...base,
    farmName: farmRows[0]?.farm_name ?? null,
    ownerName,
  };
};

// ── Owner-notify-on-Caretaker-action ─────────────────────────────────────
// One-shot action-event notifications for the Owner, written to the same
// PostgreSQL notifications table notificationController.js reads. No
// event_key: a one-shot action-event, not a lazily-regenerated reminder.

// Pure: builds the {type, sowId, breedingId, taskId, healthAssessmentId,
// data} notification payload for the Caretaker-action types this controller
// triggers. No database access — unit-testable directly. Exported for tests.
const buildOwnerNotification = (type, fields) => {
  const base = { sowId: null, breedingId: null, taskId: null, healthAssessmentId: null };
  switch (type) {
    case "caretakerJoined":
    case "invitationDeclined":
      return {
        type,
        ...base,
        // caretakerId lives in data (NOT the caretaker_id column, which would
        // make this Owner notification appear in the Caretaker's own /mine
        // list) so a tap can open that caretaker's details.
        data: { caretakerName: fields.caretakerName || "", caretakerId: fields.caretakerId || null },
      };
    case "caretakerLeaveRequested":
      return {
        type,
        ...base,
        data: {
          caretakerName: fields.caretakerName || "",
          caretakerId: fields.caretakerId || null,
          assignedSowCount: fields.assignedSowCount ?? 0,
          // No sow assignment any more: the pregnancies they were picked to farrow.
          farrowingCount: fields.farrowingCount ?? 0,
          activeTaskCount: fields.activeTaskCount ?? 0,
        },
      };
    default:
      return null;
  }
};

const notifyOwner = async (ownerId, farmId, type, fields) => {
  const notification = buildOwnerNotification(type, fields);
  if (!notification) return;
  await pool.query(
    `INSERT INTO notifications (type, farm_id, owner_id, sow_id, breeding_id, task_id, health_assessment_id, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      notification.type,
      farmId,
      ownerId,
      notification.sowId ?? null,
      notification.breedingId ?? null,
      notification.taskId ?? null,
      notification.healthAssessmentId ?? null,
      JSON.stringify(notification.data ?? {}),
    ]
  );
};

// "Name • fallback to email • fallback to role".
const actingCaretakerName = (req) =>
  req.userProfile?.displayName || req.userProfile?.email || "Caretaker";

// Pure: given every non-declined caretaker row already linked to this uid
// (plain {status, invitedAt} objects), picks which one should be treated as
// "the" record — the active one if present, else the most recently invited
// pending one. Declined rows must already be filtered out by the caller.
// Exported for unit tests.
const pickLinkedCaretaker = (rows) => {
  if (rows.length === 0) return null;
  const active = rows.find((d) => d.status === "active");
  if (active) return active;
  return [...rows].sort((a, b) => toMillis(b.invitedAt) - toMillis(a.invitedAt))[0];
};

// Pure: true when [others] (every OTHER caretaker row already linked to this
// uid, as plain {status} objects) contains an active relationship — the
// Issue 9 one-farm rule. Exported for unit tests.
const hasActiveElsewhere = (others) => others.some((c) => c.status === "active");

// Shared by getMyCaretakerRecord/acceptInvitation/declineInvitation/
// requestLeaveFarm/cancelLeaveRequest — the caller's own linked row, or null.
// Declined rows are excluded (Issue 8); among the rest, the active one wins
// if present, otherwise the most recently invited pending one.
const findMyLinkedCaretakerDoc = async (uid) => {
  const { rows } = await pool.query(`SELECT * FROM caretakers WHERE caretaker_uid = $1`, [uid]);
  const candidates = rows
    .filter((r) => r.status !== "declined")
    .map((r) => ({ _row: r, status: r.status, invitedAt: r.invited_at }));
  const picked = pickLinkedCaretaker(candidates);
  return picked ? picked._row : null;
};

// Resolves the caretaker row for ONE SPECIFIC invitation id, but only if it
// belongs to the caller — directly linked (caretaker_uid === uid) or, for a
// not-yet-linked invitation, matching the caller's own profile email.
// Returns null when the id does not exist OR does not belong to the caller.
const findMyCaretakerDocById = async (req, id) => {
  const { rows } = await pool.query(`SELECT * FROM caretakers WHERE id = $1`, [id]);
  const current = rows[0];
  if (!current) return null;

  const uid = req.user.uid;
  if (current.caretaker_uid === uid) return current;

  if (!current.caretaker_uid) {
    const email = normalizeEmail(req.userProfile?.email);
    if (email && current.email === email) {
      const { rows: updatedRows } = await pool.query(
        `UPDATE caretakers SET caretaker_uid = $1, updated_at = now() WHERE id = $2 RETURNING *`,
        [uid, id]
      );
      return updatedRows[0];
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
      return res.status(404).json({ success: false, message: "No caretaker invitation found for this account." });
    }

    const { rows } = await pool.query(`SELECT * FROM caretakers WHERE email = $1`, [email]);
    const candidates = rows.map((r) => ({ _row: r, invitedAt: r.invited_at, caretakerUid: r.caretaker_uid }));
    const picked = pickUnlinkedCaretaker(candidates);

    if (!picked) {
      return res.status(404).json({ success: false, message: "No caretaker invitation found for this account." });
    }

    const { rows: updatedRows } = await pool.query(
      `UPDATE caretakers SET caretaker_uid = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [uid, picked._row.id]
    );
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(updatedRows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load your caretaker record." });
  }
};

// Shared accept logic for acceptInvitation/acceptInvitationById — including
// the Issue 9 one-farm-at-a-time check. Returns { error } or { row }.
const performAccept = async (req, doc) => {
  if (doc.status !== "pending") {
    return { error: { status: 409, message: "This invitation is no longer pending." } };
  }

  const { rows: othersRows } = await pool.query(
    `SELECT status FROM caretakers WHERE caretaker_uid = $1 AND id != $2`,
    [req.user.uid, doc.id]
  );
  const others = othersRows.map((r) => ({ status: r.status }));
  if (hasActiveElsewhere(others)) {
    return {
      error: {
        status: 409,
        message:
          "You are already an active caretaker on another farm. Leave that farm before accepting a new invitation.",
      },
    };
  }

  const { rows } = await pool.query(
    `UPDATE caretakers SET status = 'active', joined_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
    [doc.id]
  );
  const saved = rows[0];

  try {
    await notifyOwner(saved.owner_id, saved.farm_id, "caretakerJoined", {
      caretakerName: actingCaretakerName(req),
      caretakerId: saved.id,
    });
  } catch (notifyError) {
    console.error(notifyError);
  }

  return { row: saved };
};

// Shared decline logic for declineInvitation/declineInvitationById. Returns
// { error } or { row }.
const performDecline = async (req, doc) => {
  if (doc.status !== "pending") {
    return { error: { status: 409, message: "This invitation is no longer pending." } };
  }

  const { rows } = await pool.query(
    `UPDATE caretakers SET status = 'declined', updated_at = now() WHERE id = $1 RETURNING *`,
    [doc.id]
  );
  const saved = rows[0];

  try {
    await notifyOwner(saved.owner_id, saved.farm_id, "invitationDeclined", {
      caretakerName: actingCaretakerName(req),
      caretakerId: saved.id,
    });
  } catch (notifyError) {
    console.error(notifyError);
  }

  return { row: saved };
};

// POST /api/caretakers/me/accept — legacy self-service path.
const acceptInvitation = async (req, res) => {
  try {
    const doc = await findMyLinkedCaretakerDoc(req.user.uid);
    if (!doc) {
      return res.status(404).json({ success: false, message: "No caretaker invitation found for this account." });
    }
    const { error, row } = await performAccept(req, doc);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to accept the invitation." });
  }
};

// POST /api/caretakers/me/decline — legacy self-service path.
const declineInvitation = async (req, res) => {
  try {
    const doc = await findMyLinkedCaretakerDoc(req.user.uid);
    if (!doc) {
      return res.status(404).json({ success: false, message: "No caretaker invitation found for this account." });
    }
    const { error, row } = await performDecline(req, doc);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to decline the invitation." });
  }
};

// GET /api/caretakers/me/:id — one specific invitation/relationship by id.
const getMyCaretakerRecordById = async (req, res) => {
  try {
    const doc = await findMyCaretakerDocById(req, req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Invitation not found." });
    }
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(doc) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load the invitation." });
  }
};

// POST /api/caretakers/me/:id/accept — same acceptance rules as
// acceptInvitation, scoped to one specific invitation id.
const acceptInvitationById = async (req, res) => {
  try {
    const doc = await findMyCaretakerDocById(req, req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Invitation not found." });
    }
    const { error, row } = await performAccept(req, doc);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to accept the invitation." });
  }
};

// POST /api/caretakers/me/:id/decline — same rules as declineInvitation,
// scoped to one specific invitation id.
const declineInvitationById = async (req, res) => {
  try {
    const doc = await findMyCaretakerDocById(req, req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Invitation not found." });
    }
    const { error, row } = await performDecline(req, doc);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to decline the invitation." });
  }
};

// POST /api/caretakers/me/leave — the caller requests to leave their own
// active farm. Only sets a pending leaveRequest; the Owner must act
// (approve via removeCaretaker, or decline via declineLeaveRequest).
const requestLeaveFarm = async (req, res) => {
  try {
    const doc = await findMyLinkedCaretakerDoc(req.user.uid);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "No caretaker relationship found for this account.",
      });
    }
    if (doc.status !== "active") {
      return res.status(409).json({
        success: false,
        message: "Only an active caretaker can request to leave the farm.",
      });
    }
    if (doc.leave_request_status === "pending") {
      return res.status(409).json({ success: false, message: "A leave request is already pending." });
    }

    const { rows: updatedRows } = await pool.query(
      `UPDATE caretakers SET leave_request_status = 'pending', leave_request_at = now(), updated_at = now()
       WHERE id = $1 RETURNING *`,
      [doc.id]
    );
    const saved = updatedRows[0];

    // Notify the Owner, including the same assigned-sow/active-task counts
    // the caller's own confirm dialog already showed them (sows/tasks are
    // already PostgreSQL — sowController.js/taskController.js territory, but
    // tasks itself is not migrated, so this reads the PostgreSQL tasks table
    // directly the same way removeCaretaker and other already-migrated
    // controllers read it for their own farm-scoped queries). Never blocks
    // the caretaker's own request response if it fails.
    try {
      // No sow assignment any more: what they hold is their tasks and the
      // pregnancies they were picked to farrow.
      const { rows: farrowingCountRows } = await pool.query(
        `SELECT COUNT(*)::int AS count FROM breedings WHERE farm_id = $1 AND farrowing_caretaker_id = $2 AND NOT completed`,
        [doc.farm_id, doc.id]
      );
      const { rows: taskCountRows } = await pool.query(
        `SELECT COUNT(*)::int AS count FROM tasks WHERE farm_id = $1 AND assigned_to = $2 AND NOT completed`,
        [doc.farm_id, doc.id]
      );

      await notifyOwner(doc.owner_id, doc.farm_id, "caretakerLeaveRequested", {
        caretakerName: actingCaretakerName(req),
        caretakerId: doc.id,
        assignedSowCount: 0,
        farrowingCount: farrowingCountRows[0].count,
        activeTaskCount: taskCountRows[0].count,
      });
    } catch (notifyError) {
      console.error(notifyError);
    }

    res.json({ success: true, caretaker: await serializeCaretakerForSelf(saved) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to request to leave the farm." });
  }
};

// DELETE /api/caretakers/me/leave — the caller cancels their own pending
// leave request. They remain an active caretaker on the farm.
const cancelLeaveRequest = async (req, res) => {
  try {
    const doc = await findMyLinkedCaretakerDoc(req.user.uid);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "No caretaker relationship found for this account.",
      });
    }
    if (doc.leave_request_status !== "pending") {
      return res.status(409).json({ success: false, message: "There is no pending leave request to cancel." });
    }

    const { rows } = await pool.query(
      `UPDATE caretakers SET leave_request_status = NULL, leave_request_at = NULL, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [doc.id]
    );
    res.json({ success: true, caretaker: await serializeCaretakerForSelf(rows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to cancel the leave request." });
  }
};

module.exports = {
  listCaretakers,
  inviteCaretaker,
  resendInvitation,
  setCarePermission,
  setPregnancyPermission,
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
  // exported for unit tests (pure functions — no database call)
  normalizeEmail,
  isValidEmail,
  inFarm,
  pickUnlinkedCaretaker,
  pickLinkedCaretaker,
  hasActiveElsewhere,
  isActiveOnAnotherFarm,
  buildOwnerNotification,
  buildCaretakerInvitationNotification,
  buildCaretakerNotification,
  buildRemovedFromFarmNotification,
};
