// Forgot password: before the app sends a reset link, it asks here whether
// the email has a Sow2Track account (and which role), so the screen can say
// "No Sow2Track account uses this email" instead of a vague "If an account
// exists…". Only that one fact is answered — never any farm data — and each
// device may ask only a few times a minute, so emails can't be tried in bulk.

const { getAuth } = require("firebase-admin/auth");
const { pool } = require("../config/postgres");

/** Checks per device per window. */
const MAX_CHECKS = 5;
const WINDOW_MS = 60 * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Pure: the device's address (the first one when behind Render's proxy). */
const clientKeyOf = (req) => {
  const forwarded = String(req.headers?.["x-forwarded-for"] ?? "").split(",")[0].trim();
  return forwarded || req.ip || req.socket?.remoteAddress || "unknown";
};

/** A small in-memory limiter: `allow(key, now)` is false once a key used
 *  up its checks in the window. */
const createLimiter = (max = MAX_CHECKS, windowMs = WINDOW_MS) => {
  const hits = new Map();
  return {
    allow(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      // Keep the map small: forget keys with nothing recent.
      if (hits.size > 5000) {
        for (const [k, times] of hits) if (!times.some((t) => now - t < windowMs)) hits.delete(k);
      }
      return true;
    },
  };
};

const limiter = createLimiter();

/** Pure: what the screen should do. `account` = { disabled, role } or null. */
const resetCheckStatus = (account) => {
  if (!account) return "not-registered";
  if (account.disabled) return "disabled";
  if (account.role === "Caretaker") return "caretaker";
  return "ok";
};

// POST /api/auth/reset-check { email } → { status }
const checkResetEmail = async (req, res) => {
  if (!limiter.allow(clientKeyOf(req))) {
    return res.status(429).json({ success: false, code: "too-many", message: "Too many tries. Please wait a minute." });
  }
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ success: false, code: "invalid-email", message: "That email address looks invalid." });
  }
  try {
    let record = null;
    try {
      record = await getAuth().getUserByEmail(email);
    } catch (error) {
      if (error?.code !== "auth/user-not-found") throw error;
    }
    let account = null;
    if (record) {
      const { rows } = await pool.query(`SELECT role FROM users WHERE uid = $1`, [record.uid]);
      account = { disabled: Boolean(record.disabled), role: rows[0]?.role ?? null };
    }
    return res.json({ success: true, status: resetCheckStatus(account) });
  } catch (error) {
    console.error("checkResetEmail:", error);
    return res.status(500).json({ success: false, message: "Could not check this email. Please try again." });
  }
};

module.exports = { checkResetEmail, resetCheckStatus, createLimiter, clientKeyOf };
