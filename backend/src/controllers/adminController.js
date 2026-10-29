const crypto = require("crypto");
const { pool } = require("../config/postgres");

// ── Sow2Track Admin (account recovery, step 3) ──────────────────────────────
// The team's account help desk: find a person, see their login facts, and
// help them back in — send a reset link, sign out everywhere, disable /
// enable, and (Owners only, after checking it's really them) change their
// login email. Never farm records, never passwords. Every action is written
// to admin_actions (who, what, when, why); rows are only ever added.

// Lazy so tests never load firebase-admin.
const firebaseAuth = () => require("../config/firebase").auth;
const inTests = () => Boolean(process.env.NODE_TEST_CONTEXT);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** How the team confirms an Owner is really them: something only the Owner
 *  has — a call to the phone SAVED on the account, or a code sent to the
 *  recovery email SAVED on it. (Farm questions don't count: a caretaker
 *  knows those answers too.) */
const CONFIRM_METHODS = ["phoneCall", "recoveryEmailCode"];

/** Pure: why a login-email change can't go ahead, or null when it can.
 *  `target` is the account row (email, phone, recovery_email). */
const emailChangeProblem = ({ newEmail, confirmedBy, notes }, target) => {
  const email = typeof newEmail === "string" ? newEmail.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) return "INVALID_EMAIL";
  if (email === String(target.email || "").trim().toLowerCase()) return "SAME_EMAIL";
  if (!CONFIRM_METHODS.includes(confirmedBy)) return "NEED_CONFIRMATION";
  if (confirmedBy === "phoneCall" && !target.phone) return "NO_PHONE_SAVED";
  if (confirmedBy === "recoveryEmailCode" && !target.recovery_email) return "NO_RECOVERY_EMAIL_SAVED";
  if (typeof notes !== "string" || !notes.trim()) return "NEED_NOTES";
  return null;
};

// ── One-time code ──────────────────────────────────────────────────────────
// The app makes a 6-digit code for one Owner; the team emails it by hand to
// the recovery email SAVED on the account; the Owner sends it back and the
// app checks it. Only a hash is kept.
const CODE_MINUTES = 15;
const CODE_TRIES = 5;
// A checked code unlocks the email change for this long.
const CODE_USE_MINUTES = 30;
const hashCode = (code) => crypto.createHash("sha256").update(String(code)).digest("hex");
const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, "0");

/** Pure: why a typed code isn't accepted, or null. `row` = the latest code. */
const codeProblem = (row, typed, now = new Date()) => {
  if (!row) return "NO_CODE";
  if (row.verified_at) return null;
  if (new Date(row.expires_at) <= now) return "CODE_EXPIRED";
  if (row.attempts >= CODE_TRIES) return "TOO_MANY_TRIES";
  if (!/^\d{6}$/.test(String(typed ?? "").trim())) return "WRONG_CODE";
  return hashCode(String(typed).trim()) === row.code_hash ? null : "WRONG_CODE";
};

/** Pure: the team never acts on itself or another team account. */
const actionBlockedFor = (target, adminUid) => {
  if (!target) return "NOT_FOUND";
  if (target.uid === adminUid || target.role === "Admin") return "TEAM_ACCOUNT";
  return null;
};

/** Firebase login facts per uid: verified, disabled, last sign-in. */
const loginFactsOf = async (uids) => {
  const out = new Map();
  if (uids.length === 0 || inTests()) return out;
  for (let i = 0; i < uids.length; i += 100) {
    try {
      const { users } = await firebaseAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
      for (const u of users) {
        out.set(u.uid, {
          emailVerified: u.emailVerified,
          disabled: u.disabled,
          lastSignInAt: u.metadata?.lastRefreshTime || u.metadata?.lastSignInTime || null,
        });
      }
    } catch (error) {
      console.error("admin loginFactsOf:", error.message || error);
    }
  }
  return out;
};

/** Signed out on every device (within the hour) and no more pop-ups. */
const signOutEverywhere = async (uid) => {
  await pool.query(`DELETE FROM push_tokens WHERE user_uid = $1`, [uid]);
  if (!inTests()) await firebaseAuth().revokeRefreshTokens(uid);
};

const logAction = (adminUid, targetUid, action, details = {}, reason = "") =>
  pool.query(
    `INSERT INTO admin_actions (admin_uid, target_uid, action, details, reason)
     VALUES ($1, $2, $3, $4, $5)`,
    [adminUid, targetUid, action, JSON.stringify(details), typeof reason === "string" ? reason.trim() : ""]
  );

const serializeAccount = (row, facts) => ({
  uid: row.uid,
  displayName: row.display_name,
  email: row.email,
  role: row.role,
  phone: row.phone || null,
  ...(row.role === "Owner" ? { recoveryEmail: row.recovery_email || null } : {}),
  // A team account's sign-up farm is never used.
  farms: row.role === "Admin" ? [] : row.farms || [],
  createdAt: row.created_at,
  emailVerified: facts?.emailVerified ?? null,
  disabled: facts?.disabled ?? false,
  lastSignInAt: facts?.lastSignInAt ?? null,
});

const ACCOUNT_SELECT = `
  SELECT u.uid, u.email, u.display_name, u.role, u.phone, u.recovery_email, u.created_at,
         COALESCE(owned.names, joined.names, '{}') AS farms
  FROM users u
  LEFT JOIN LATERAL (
    SELECT array_agg(f.farm_name ORDER BY f.created_at) AS names
    FROM farms f WHERE f.owner_id = u.uid AND f.status = 'active'
  ) owned ON true
  LEFT JOIN LATERAL (
    SELECT array_agg(f.farm_name ORDER BY c.created_at) AS names
    FROM caretakers c JOIN farms f ON f.id = c.farm_id
    WHERE c.caretaker_uid = u.uid AND c.status = 'active'
  ) joined ON true`;

const findTarget = async (uid) => {
  const { rows } = await pool.query(`${ACCOUNT_SELECT} WHERE u.uid = $1`, [uid]);
  return rows[0] || null;
};

const refuse = (res, problem) => {
  if (problem === "NOT_FOUND") {
    return res.status(404).json({ success: false, reason: problem, message: "Account not found." });
  }
  return res.status(403).json({
    success: false,
    reason: problem,
    message: "Team accounts can't be changed here.",
  });
};

// GET /api/admin/accounts?q= — everyone, newest first; search by name,
// email, phone, recovery email or farm name.
const listAccounts = async (req, res) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const digits = q.replace(/\D/g, "");
    const { rows } = await pool.query(
      `${ACCOUNT_SELECT}
       WHERE $1 = ''
          OR lower(u.email) LIKE $2
          OR lower(u.display_name) LIKE $2
          OR lower(COALESCE(u.recovery_email, '')) LIKE $2
          OR ($3 <> '' AND regexp_replace(COALESCE(u.phone, ''), '\\D', '', 'g') LIKE '%' || $3 || '%')
          OR EXISTS (SELECT 1 FROM farms f WHERE f.owner_id = u.uid AND lower(f.farm_name) LIKE $2)
       ORDER BY u.created_at DESC
       LIMIT 200`,
      [q, `%${q}%`, digits.length >= 3 ? digits : ""]
    );
    const facts = await loginFactsOf(rows.map((r) => r.uid));
    res.json({ success: true, accounts: rows.map((r) => serializeAccount(r, facts.get(r.uid))) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load accounts." });
  }
};

// GET /api/admin/accounts/:uid — one account, its farms (names and sizes
// only, for checking identity answers) and the team's past actions on it.
const getAccount = async (req, res) => {
  try {
    const row = await findTarget(req.params.uid);
    if (!row) return refuse(res, "NOT_FOUND");
    const facts = await loginFactsOf([row.uid]);

    const { rows: farmRows } =
      row.role === "Owner"
        ? await pool.query(
            `SELECT f.farm_name AS name,
                    (SELECT count(*)::int FROM sows s WHERE s.farm_id = f.id AND NOT s.archived) AS sows,
                    (SELECT count(*)::int FROM caretakers c WHERE c.farm_id = f.id AND c.status = 'active') AS caretakers,
                    (SELECT array_agg(COALESCE(cu.display_name, c.email) ORDER BY c.created_at)
                       FROM caretakers c LEFT JOIN users cu ON cu.uid = c.caretaker_uid
                      WHERE c.farm_id = f.id AND c.status = 'active') AS caretaker_names
               FROM farms f WHERE f.owner_id = $1 AND f.status = 'active'
              ORDER BY f.created_at`,
            [row.uid]
          )
        : await pool.query(
            `SELECT f.farm_name AS name, ou.display_name AS owner_name
               FROM caretakers c JOIN farms f ON f.id = c.farm_id
               LEFT JOIN users ou ON ou.uid = f.owner_id
              WHERE c.caretaker_uid = $1 AND c.status = 'active'
              ORDER BY c.created_at`,
            [row.uid]
          );

    const { rows: actionRows } = await pool.query(
      `SELECT a.id, a.action, a.details, a.reason, a.created_at, au.display_name AS admin_name
         FROM admin_actions a LEFT JOIN users au ON au.uid = a.admin_uid
        WHERE a.target_uid = $1
        ORDER BY a.created_at DESC LIMIT 20`,
      [row.uid]
    );

    // Owners: other accounts that log in with this recovery email, or saved
    // the same phone — whoever answers there might not be the Owner.
    const sharedWith = { recoveryEmail: [], phone: [] };
    if (row.role === "Owner" && (row.recovery_email || row.phone)) {
      const { rows: shareRows } = await pool.query(
        `SELECT display_name, role,
                ($2 <> '' AND lower(email) = $2) AS by_email,
                ($3 <> '' AND regexp_replace(COALESCE(phone, ''), '\\D', '', 'g') = $3) AS by_phone
           FROM users
          WHERE uid <> $1
            AND (($2 <> '' AND lower(email) = $2)
              OR ($3 <> '' AND regexp_replace(COALESCE(phone, ''), '\\D', '', 'g') = $3))
          LIMIT 10`,
        [
          row.uid,
          String(row.recovery_email || "").trim().toLowerCase(),
          String(row.phone || "").replace(/\D/g, ""),
        ]
      );
      for (const s of shareRows) {
        const who = { name: s.display_name || null, role: s.role };
        if (s.by_email) sharedWith.recoveryEmail.push(who);
        if (s.by_phone) sharedWith.phone.push(who);
      }
    }

    res.json({
      success: true,
      account: {
        ...serializeAccount(row, facts.get(row.uid)),
        ...(row.role === "Owner" ? { sharedWith } : {}),
        farmDetails: farmRows.map((f) => ({
          name: f.name,
          ...(row.role === "Owner"
            ? { sows: f.sows, caretakers: f.caretakers, caretakerNames: f.caretaker_names || [] }
            : { ownerName: f.owner_name || null }),
        })),
        actions: actionRows.map((a) => ({
          id: a.id,
          action: a.action,
          details: a.details || {},
          reason: a.reason,
          createdAt: a.created_at,
          adminName: a.admin_name || null,
        })),
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load the account." });
  }
};

// POST /api/admin/accounts/:uid/reset-link — the Web page sends the reset
// email itself (Firebase); this records that it was sent.
const recordResetLink = async (req, res) => {
  try {
    const target = await findTarget(req.params.uid);
    const problem = actionBlockedFor(target, req.user.uid);
    if (problem) return refuse(res, problem);
    await logAction(req.user.uid, target.uid, "sendResetLink", { email: target.email }, req.body?.reason);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to record the reset link." });
  }
};

// POST /api/admin/accounts/:uid/sign-out — signed out on every device.
const signOutAccount = async (req, res) => {
  try {
    const target = await findTarget(req.params.uid);
    const problem = actionBlockedFor(target, req.user.uid);
    if (problem) return refuse(res, problem);
    await signOutEverywhere(target.uid);
    await logAction(req.user.uid, target.uid, "signOutEverywhere", {}, req.body?.reason);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to sign the account out." });
  }
};

// POST /api/admin/accounts/:uid/disable { reason } and /enable — a disabled
// account can't log in (and is signed out everywhere); nothing is deleted.
const setDisabled = (disabled) => async (req, res) => {
  try {
    const target = await findTarget(req.params.uid);
    const problem = actionBlockedFor(target, req.user.uid);
    if (problem) return refuse(res, problem);
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (disabled && !reason) {
      return res.status(400).json({ success: false, reason: "NEED_REASON", message: "Say why the account is disabled." });
    }
    if (!inTests()) await firebaseAuth().updateUser(target.uid, { disabled });
    if (disabled) await signOutEverywhere(target.uid);
    await logAction(req.user.uid, target.uid, disabled ? "disable" : "enable", {}, reason);
    res.json({ success: true, disabled });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update the account." });
  }
};

// POST /api/admin/accounts/:uid/change-email { newEmail, confirmedBy, notes }
// — Owners only, after a call to their saved phone or a code to their saved
// recovery email. Same account, so the
// farm and all its records stay; the Web page then sends a setup (reset)
// link to the new email so the Owner picks their own password.
const changeLoginEmail = async (req, res) => {
  try {
    const target = await findTarget(req.params.uid);
    const blocked = actionBlockedFor(target, req.user.uid);
    if (blocked) return refuse(res, blocked);
    if (target.role !== "Owner") {
      return res.status(400).json({
        success: false,
        reason: "OWNERS_ONLY",
        message: "Only an Owner's login email is changed here. A caretaker's Owner re-invites them instead.",
      });
    }
    const problem = emailChangeProblem(req.body || {}, target);
    if (problem) {
      const messages = {
        INVALID_EMAIL: "Check the new email.",
        SAME_EMAIL: "That is already their login email.",
        NEED_CONFIRMATION: "Confirm it's them first: call their saved phone or send a code to their recovery email.",
        NO_PHONE_SAVED: "This account has no phone saved — use the recovery email, or it can't be confirmed.",
        NO_RECOVERY_EMAIL_SAVED: "This account has no recovery email saved — call their saved phone instead.",
        NEED_NOTES: "Add notes on how you confirmed it's them.",
      };
      return res.status(400).json({ success: false, reason: problem, message: messages[problem] });
    }
    const newEmail = req.body.newEmail.trim().toLowerCase();
    const confirmedBy = req.body.confirmedBy;
    const confirmedWith = confirmedBy === "phoneCall" ? target.phone : target.recovery_email;
    // "Confirmed by code": the app must have checked the code (not just the
    // team saying so) — a checked, unused code from the last 30 minutes.
    let codeId = null;
    if (confirmedBy === "recoveryEmailCode") {
      const { rows: codes } = await pool.query(
        `SELECT id FROM admin_codes
         WHERE target_uid = $1 AND verified_at IS NOT NULL AND used_at IS NULL
           AND verified_at > now() - ($2 || ' minutes')::interval
         ORDER BY verified_at DESC LIMIT 1`,
        [target.uid, String(CODE_USE_MINUTES)]
      );
      if (!codes[0]) {
        return res.status(400).json({
          success: false,
          reason: "CODE_NOT_CHECKED",
          message: "Check the code first — the Owner's code must be correct before the email can change.",
        });
      }
      codeId = codes[0].id;
    }

    const { rows: taken } = await pool.query(`SELECT 1 FROM users WHERE lower(email) = $1 AND uid <> $2`, [newEmail, target.uid]);
    if (taken.length > 0) {
      return res.status(409).json({ success: false, reason: "EMAIL_IN_USE", message: "Another account already uses that email." });
    }
    if (!inTests()) {
      try {
        await firebaseAuth().updateUser(target.uid, { email: newEmail, emailVerified: false });
      } catch (error) {
        if (error?.code === "auth/email-already-exists") {
          return res.status(409).json({ success: false, reason: "EMAIL_IN_USE", message: "Another account already uses that email." });
        }
        throw error;
      }
    }
    await pool.query(`UPDATE users SET email = $1, updated_at = now() WHERE uid = $2`, [newEmail, target.uid]);
    if (codeId) await pool.query(`UPDATE admin_codes SET used_at = now() WHERE id = $1`, [codeId]);
    await signOutEverywhere(target.uid);
    // The request it came from is done.
    if (typeof req.body.requestId === "string" && req.body.requestId) {
      await pool.query(
        `UPDATE help_requests SET status = 'done', done_by = $2, done_at = now(), done_note = $3
         WHERE id = $1 AND status = 'pending'`,
        [req.body.requestId, req.user.uid, "Login email changed"]
      );
    }
    await logAction(
      req.user.uid,
      target.uid,
      "changeLoginEmail",
      { oldEmail: target.email, newEmail, confirmedBy, confirmedWith },
      req.body.notes
    );
    res.json({ success: true, email: newEmail });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to change the login email." });
  }
};

// POST /api/admin/accounts/:uid/code — a new 6-digit code for an Owner with
// a recovery email saved. The code is shown once to the team, who emails it
// by hand to that recovery email. Valid 15 minutes, 5 tries.
const issueCode = async (req, res) => {
  try {
    const target = await findTarget(req.params.uid);
    const blocked = actionBlockedFor(target, req.user.uid);
    if (blocked) return refuse(res, blocked);
    if (target.role !== "Owner") {
      return res.status(400).json({ success: false, reason: "OWNERS_ONLY", message: "Codes are for Owners only." });
    }
    if (!target.recovery_email) {
      return res.status(400).json({
        success: false,
        reason: "NO_RECOVERY_EMAIL_SAVED",
        message: "This account has no recovery email saved — call their saved phone instead.",
      });
    }
    const code = newCode();
    const expiresAt = new Date(Date.now() + CODE_MINUTES * 60 * 1000);
    await pool.query(
      `INSERT INTO admin_codes (target_uid, code_hash, sent_to, created_by, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [target.uid, hashCode(code), target.recovery_email, req.user.uid, expiresAt.toISOString()]
    );
    await logAction(req.user.uid, target.uid, "issueCode", { sentTo: target.recovery_email });
    res.status(201).json({ success: true, code, sentTo: target.recovery_email, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to make a code." });
  }
};

// POST /api/admin/accounts/:uid/code/check { code } — the code the Owner
// sent back. Right: the email change unlocks (30 minutes).
const checkCode = async (req, res) => {
  try {
    const target = await findTarget(req.params.uid);
    const blocked = actionBlockedFor(target, req.user.uid);
    if (blocked) return refuse(res, blocked);
    const { rows } = await pool.query(
      `SELECT id, code_hash, expires_at, attempts, verified_at FROM admin_codes
       WHERE target_uid = $1 AND used_at IS NULL ORDER BY created_at DESC LIMIT 1`,
      [target.uid]
    );
    const row = rows[0] || null;
    const problem = codeProblem(row, req.body?.code);
    if (problem === "WRONG_CODE") {
      await pool.query(`UPDATE admin_codes SET attempts = attempts + 1 WHERE id = $1`, [row.id]);
    }
    if (problem) {
      const messages = {
        NO_CODE: "Make a code first.",
        CODE_EXPIRED: "That code has expired. Make a new one.",
        TOO_MANY_TRIES: "Too many wrong tries. Make a new code.",
        WRONG_CODE: "That code isn't right.",
      };
      const triesLeft = row ? Math.max(CODE_TRIES - row.attempts - (problem === "WRONG_CODE" ? 1 : 0), 0) : 0;
      return res.status(400).json({ success: false, reason: problem, message: messages[problem], triesLeft });
    }
    if (!row.verified_at) await pool.query(`UPDATE admin_codes SET verified_at = now() WHERE id = $1`, [row.id]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to check the code." });
  }
};

// ── Requests ────────────────────────────────────────────────────────────────

/** The account a request most likely is: the email they used, else their
 *  farm's name, else their name — Owners only (caretakers ask their Owner). */
const likelyAccountOf = async (request) => {
  const tries = [
    request.old_email ? [`lower(u.email) = $1`, request.old_email.toLowerCase()] : null,
    request.farm_name ? [`EXISTS (SELECT 1 FROM farms f WHERE f.owner_id = u.uid AND lower(f.farm_name) = $1)`, request.farm_name.trim().toLowerCase()] : null,
    request.name ? [`lower(u.display_name) = $1`, request.name.trim().toLowerCase()] : null,
  ].filter(Boolean);
  for (const [where, value] of tries) {
    const { rows } = await pool.query(`${ACCOUNT_SELECT} WHERE u.role = 'Owner' AND ${where} ORDER BY u.created_at DESC LIMIT 1`, [value]);
    if (rows[0]) {
      const r = rows[0];
      return {
        uid: r.uid,
        displayName: r.display_name,
        email: r.email,
        farms: r.farms || [],
        phoneSaved: Boolean(r.phone),
        recoveryEmailSaved: Boolean(r.recovery_email),
      };
    }
  }
  return null;
};

// GET /api/admin/requests?status=pending|done — newest first, each with the
// account it most likely is.
const listRequests = async (req, res) => {
  try {
    const status = req.query.status === "done" ? "done" : "pending";
    const { rows } = await pool.query(
      `SELECT r.*, u.display_name AS done_by_name FROM help_requests r
       LEFT JOIN users u ON u.uid = r.done_by
       WHERE r.status = $1 ORDER BY r.created_at DESC LIMIT 200`,
      [status]
    );
    const { rows: counts } = await pool.query(`SELECT count(*)::int AS n FROM help_requests WHERE status = 'pending'`);
    const requests = [];
    for (const r of rows) {
      requests.push({
        id: r.id,
        name: r.name,
        farmName: r.farm_name,
        oldEmail: r.old_email || null,
        contactEmail: r.contact_email,
        message: r.message,
        status: r.status,
        createdAt: r.created_at,
        doneAt: r.done_at,
        doneByName: r.done_by_name || null,
        doneNote: r.done_note || "",
        likely: await likelyAccountOf(r),
      });
    }
    res.json({ success: true, requests, pendingCount: counts[0]?.n ?? 0 });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load requests." });
  }
};

// POST /api/admin/requests/:id/close { note, targetUid? } — done without an
// email change (e.g. a reset link was enough, or not really them).
const closeRequest = async (req, res) => {
  try {
    const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    if (!note) return res.status(400).json({ success: false, reason: "NEED_NOTE", message: "Say how it was solved." });
    const { rows } = await pool.query(
      `UPDATE help_requests SET status = 'done', done_by = $2, done_at = now(), done_note = $3
       WHERE id = $1 AND status = 'pending' RETURNING id, name, contact_email`,
      [req.params.id, req.user.uid, note]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: "Request not found or already done." });
    await logAction(
      req.user.uid,
      typeof req.body?.targetUid === "string" ? req.body.targetUid : "",
      "closeRequest",
      { requestName: rows[0].name, contactEmail: rows[0].contact_email },
      note
    );
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to close the request." });
  }
};

// GET /api/admin/actions — the action log, newest first.
const listActions = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT a.id, a.action, a.details, a.reason, a.created_at, a.target_uid,
              au.display_name AS admin_name,
              tu.display_name AS target_name, tu.email AS target_email, tu.role AS target_role
         FROM admin_actions a
         LEFT JOIN users au ON au.uid = a.admin_uid
         LEFT JOIN users tu ON tu.uid = a.target_uid
        ORDER BY a.created_at DESC
        LIMIT 300`
    );
    res.json({
      success: true,
      actions: rows.map((a) => ({
        id: a.id,
        action: a.action,
        details: a.details || {},
        reason: a.reason,
        createdAt: a.created_at,
        adminName: a.admin_name || null,
        targetUid: a.target_uid,
        targetName: a.target_name || null,
        targetEmail: a.target_email || null,
        targetRole: a.target_role || null,
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load the action log." });
  }
};

module.exports = {
  CONFIRM_METHODS,
  CODE_TRIES,
  codeProblem,
  hashCode,
  emailChangeProblem,
  actionBlockedFor,
  listAccounts,
  getAccount,
  recordResetLink,
  signOutAccount,
  disableAccount: setDisabled(true),
  enableAccount: setDisabled(false),
  changeLoginEmail,
  issueCode,
  checkCode,
  listRequests,
  closeRequest,
  listActions,
};
