const { pool } = require("../config/postgres");

// ── "Request help from the team" (login page, no login needed) ──────────────
// An Owner who can't get in sends their name, farm, the email they used (if
// they remember) and an email they can open now. It lands in the Admin
// page's Requests tab. Never a password.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// One person can't flood the team: 3 requests a day from the same email.
const MAX_PER_DAY = 3;

const clean = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** Pure: why this request can't be sent, or null. */
const requestProblem = (body) => {
  const name = clean(body?.name, 120);
  const contactEmail = clean(body?.contactEmail, 200).toLowerCase();
  const oldEmail = clean(body?.oldEmail, 200).toLowerCase();
  if (name.length < 2) return "NEED_NAME";
  if (!EMAIL_RE.test(contactEmail)) return "NEED_CONTACT_EMAIL";
  if (oldEmail && !EMAIL_RE.test(oldEmail)) return "BAD_OLD_EMAIL";
  return null;
};

const MESSAGES = {
  NEED_NAME: "Type your name.",
  NEED_CONTACT_EMAIL: "Type an email you can open now.",
  BAD_OLD_EMAIL: "Check the email you used before, or leave it empty.",
  TOO_MANY: "You already sent requests today. The team will reply to your email.",
};

// POST /api/help-requests { name, farmName, oldEmail, contactEmail, message }
const createHelpRequest = async (req, res) => {
  try {
    const problem = requestProblem(req.body);
    if (problem) return res.status(400).json({ success: false, reason: problem, message: MESSAGES[problem] });
    const contactEmail = clean(req.body.contactEmail, 200).toLowerCase();
    const { rows: recent } = await pool.query(
      `SELECT count(*)::int AS n FROM help_requests
       WHERE lower(contact_email) = $1 AND created_at > now() - interval '1 day'`,
      [contactEmail]
    );
    if ((recent[0]?.n ?? 0) >= MAX_PER_DAY) {
      return res.status(429).json({ success: false, reason: "TOO_MANY", message: MESSAGES.TOO_MANY });
    }
    await pool.query(
      `INSERT INTO help_requests (name, farm_name, old_email, contact_email, message)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        clean(req.body.name, 120),
        clean(req.body.farmName, 120),
        clean(req.body.oldEmail, 200).toLowerCase(),
        contactEmail,
        clean(req.body.message, 1000),
      ]
    );
    res.status(201).json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Couldn't send your request. Try again." });
  }
};

module.exports = { requestProblem, createHelpRequest, MAX_PER_DAY };
