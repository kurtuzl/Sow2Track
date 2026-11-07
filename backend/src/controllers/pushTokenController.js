// This phone's (or browser's) push device ID (FCM token) — saved after
// sign-in / "Turn on pop-ups", forgotten on log out, so pop-ups reach the
// person signed in on it (and nobody else).
const { pool } = require("../config/postgres");

const MAX_TOKEN = 4096;

const tokenOf = (body) => {
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  return token && token.length <= MAX_TOKEN ? token : null;
};

// POST /api/users/push-token { token } — this phone is now this person's.
// A phone that changed hands moves to the new person.
const savePushToken = async (req, res) => {
  try {
    const token = tokenOf(req.body);
    if (!token) return res.status(400).json({ success: false, message: "token is required." });
    // A browser (Web pop-ups) says so; a phone is Android.
    const platform = req.body?.platform === "web" ? "web" : "android";
    await pool.query(
      `INSERT INTO push_tokens (token, user_uid, platform)
       VALUES ($1, $2, $3)
       ON CONFLICT (token) DO UPDATE SET user_uid = EXCLUDED.user_uid, platform = EXCLUDED.platform, last_seen_at = now()`,
      [token, req.user.uid, platform]
    );
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save this phone for notifications." });
  }
};

// DELETE /api/users/push-token { token } — log out: no more pop-ups here.
const deletePushToken = async (req, res) => {
  try {
    const token = tokenOf(req.body);
    if (!token) return res.status(400).json({ success: false, message: "token is required." });
    await pool.query(`DELETE FROM push_tokens WHERE token = $1 AND user_uid = $2`, [token, req.user.uid]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to remove this phone." });
  }
};

module.exports = { savePushToken, deletePushToken };
