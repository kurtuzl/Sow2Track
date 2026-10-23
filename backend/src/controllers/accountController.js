const { getAuth } = require("firebase-admin/auth");
const { pool } = require("../config/postgres");

// ── Delete my account (Settings → Delete account), Owner or Caretaker ──────
// The apps show what will be lost (deletePreview), then ask for a typed code
// and the password: the password re-signs them in on the device, and this
// server only accepts a sign-in from the last few minutes — a phone left
// unlocked can't delete the account with the code alone.
//
// Owner: every farm they own and everything in it is erased (sows, boars,
// breedings, farrowings, checks, care, tasks, notifications); their
// caretakers lose the farm and see "not on a farm yet" (their accounts stay).
// Caretaker: they leave every farm; the farm keeps its history (checks and
// farrowings they recorded keep their name), and work given to them goes
// back to the Owner. A caretaker with records keeps a nameless shell row
// (email / phone / devices wiped) — those records point at it.

/** The sign-in must be this fresh (seconds) to delete the account. */
const RECENT_SIGN_IN_SECONDS = 5 * 60;

/** Pure: the token's sign-in is recent enough (auth_time, in seconds). */
const signedInRecently = (decodedToken, nowMs = Date.now()) => {
  const authTime = Number(decodedToken?.auth_time);
  return Number.isFinite(authTime) && nowMs / 1000 - authTime <= RECENT_SIGN_IN_SECONDS;
};

// Child tables first (each farm's rows): RESTRICT links mean the order matters.
const OWNER_FARM_TABLES = [
  "health_assessment_requests",
  "health_assessment_activities",
  "health_assessments",
  "tasks",
  "vaccination_records",
  "pregnancy_checks",
  "notifications",
  "breedings",
  "sows",
  "boars",
  "caretakers",
];

const roleOf = async (uid) => {
  const { rows } = await pool.query(`SELECT role, display_name FROM users WHERE uid = $1`, [uid]);
  return rows[0] ?? null;
};

// GET /api/users/me/delete-preview — what deleting this account removes.
const deletePreview = async (req, res) => {
  try {
    const me = await roleOf(req.user.uid);
    if (!me) return res.status(404).json({ success: false, message: "Account not found." });

    if (me.role === "Owner") {
      const { rows } = await pool.query(
        `SELECT f.id, f.farm_name AS name,
           (SELECT count(*)::int FROM sows s WHERE s.farm_id = f.id) AS sows,
           (SELECT count(*)::int FROM boars b WHERE b.farm_id = f.id) AS boars,
           (SELECT count(*)::int FROM breedings br WHERE br.farm_id = f.id) AS breedings,
           (SELECT count(*)::int FROM health_assessments h WHERE h.farm_id = f.id) AS "healthChecks",
           (SELECT count(*)::int FROM tasks t WHERE t.farm_id = f.id) AS tasks,
           (SELECT count(*)::int FROM caretakers c WHERE c.farm_id = f.id AND c.status = 'active') AS caretakers
         FROM farms f WHERE f.owner_id = $1 ORDER BY f.created_at`,
        [req.user.uid]
      );
      return res.json({ success: true, role: "Owner", farms: rows });
    }

    if (me.role === "Caretaker") {
      const { rows } = await pool.query(
        `SELECT c.id, f.farm_name AS "farmName", c.status,
           (SELECT count(*)::int FROM tasks t WHERE t.assigned_to = c.id AND NOT t.completed) AS "openTasks",
           (SELECT count(*)::int FROM breedings b WHERE b.farrowing_caretaker_id = c.id AND NOT b.completed) AS farrowings
         FROM caretakers c JOIN farms f ON f.id = c.farm_id
         WHERE c.caretaker_uid = $1 AND c.status IN ('active', 'pending')`,
        [req.user.uid]
      );
      return res.json({ success: true, role: "Caretaker", farms: rows });
    }

    return res.status(403).json({ success: false, message: "This account can't be deleted here." });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Could not load your account." });
  }
};

const deleteOwnerData = async (client, uid) => {
  const { rows: farms } = await client.query(`SELECT id FROM farms WHERE owner_id = $1`, [uid]);
  for (const { id } of farms) {
    for (const table of OWNER_FARM_TABLES) {
      await client.query(`DELETE FROM ${table} WHERE farm_id = $1`, [id]);
    }
  }
  await client.query(`DELETE FROM notifications WHERE owner_id = $1`, [uid]);
  await client.query(`DELETE FROM farms WHERE owner_id = $1`, [uid]);
  await client.query(`DELETE FROM push_tokens WHERE user_uid = $1`, [uid]);
  await client.query(`DELETE FROM users WHERE uid = $1`, [uid]);
};

const deleteCaretakerData = async (client, uid, name) => {
  const { rows: links } = await client.query(
    `SELECT id, farm_id, owner_id, status FROM caretakers WHERE caretaker_uid = $1`,
    [uid]
  );
  for (const link of links) {
    // Their own notices go; the Owner hears they left (only if they'd joined).
    await client.query(`DELETE FROM notifications WHERE caretaker_id = $1`, [link.id]);
    if (link.status === "active") {
      await client.query(
        `INSERT INTO notifications (type, farm_id, owner_id, data) VALUES ('caretakerAccountDeleted', $1, $2, $3)`,
        [link.farm_id, link.owner_id, JSON.stringify({ caretakerName: name || "" })]
      );
    }
    // Their tasks, farrowings and sows go back to the Owner (links SET NULL).
    await client.query(`DELETE FROM caretakers WHERE id = $1`, [link.id]);
  }
  await client.query(`DELETE FROM notifications WHERE recipient_uid = $1`, [uid]);
  await client.query(`DELETE FROM push_tokens WHERE user_uid = $1`, [uid]);

  // Fully gone, unless the farm's records point at them (their health
  // checks): then a nameless shell — no email, phone or devices.
  await client.query("SAVEPOINT remove_user");
  try {
    await client.query(`DELETE FROM users WHERE uid = $1`, [uid]);
  } catch (error) {
    if (error.code !== "23503") throw error;
    await client.query("ROLLBACK TO SAVEPOINT remove_user");
    await client.query(
      `UPDATE users SET email = $2, phone = NULL, recovery_email = NULL, farm_id = NULL,
         pending_farm_name = NULL, notification_settings = '{}'::jsonb, updated_at = now()
       WHERE uid = $1`,
      [uid, `deleted-${uid}@deleted.sow2track`]
    );
  }
};

// DELETE /api/users/me — erase this account (see the top of this file).
const deleteMyAccount = async (req, res) => {
  const uid = req.user.uid;
  if (!signedInRecently(req.user)) {
    return res.status(401).json({
      success: false,
      code: "recent-login-required",
      message: "Please enter your password again to delete your account.",
    });
  }
  const me = await roleOf(uid).catch(() => null);
  if (!me) return res.status(404).json({ success: false, message: "Account not found." });
  if (me.role !== "Owner" && me.role !== "Caretaker") {
    return res.status(403).json({ success: false, message: "This account can't be deleted here." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (me.role === "Owner") await deleteOwnerData(client, uid);
    else await deleteCaretakerData(client, uid, me.display_name);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("deleteMyAccount:", error);
    return res.status(500).json({ success: false, message: "Could not delete your account. Nothing was deleted." });
  } finally {
    client.release();
  }

  // The data is gone; now the sign-in itself.
  try {
    await getAuth().deleteUser(uid);
  } catch (error) {
    if (error?.code !== "auth/user-not-found") console.error("deleteMyAccount (sign-in):", error);
  }
  return res.json({ success: true });
};

module.exports = { deletePreview, deleteMyAccount, signedInRecently, OWNER_FARM_TABLES };
