const { pool } = require("../config/postgres");

// ── Account contact (account recovery, step 2) ─────────────────────────────
// phone: optional, contact only (never a login). recoveryEmail: Owners only,
// optional — used only to confirm it's really them if they're locked out.

/** Pure: a phone number as typed ("0917 123 4567", "+63 917-123-4567") →
 *  tidy text, "" to clear, or null when it isn't a phone number. */
const normalizePhone = (value) => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return trimmed.replace(/\s+/g, " ");
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Phase 2 Preferences defaults — match the Figma Make prototype's
// AppContext.tsx exactly (farrowingPrepDays: 7, all toggles default on).
// taskOverdueTiming/sowAttentionTiming are fixed "Immediately" in the
// prototype's own UI (no control to change them), so they are not stored as
// variable preference data.
//
// `taskReminderDays` is frozen/legacy (Phase 2) — never read by current
// reminder logic, kept only so old stored values aren't destroyed. Task
// Reminder timing is now `taskReminderMinutes` (Phase 4G), a fixed offset
// list. Requirement 20 removed the old "1 day before" (1440) option and
// changed the default to 15 ("15 minutes before") — see
// `normalizeTaskReminderMinutes` below for how an account that already saved
// the now-removed 1440 value safely falls back to the new default, and
// getMyProfile's merge for why the default reaches accounts that have never
// saved this field at all.
//
// Matches the PostgreSQL users.notification_settings column's own DEFAULT
// (see scripts/neon-schema.sql) — duplicated here (not read off the schema)
// so this merge logic has no runtime dependency on the database's default
// literal matching this object.
const DEFAULT_NOTIFICATION_SETTINGS = {
  farrowingReminders: true,
  taskReminders: true,
  sowAttentionAlerts: true,
  caretakerActivity: true,
  // Heat check reminders (guided pregnancy check) — its own switch.
  heatCheckReminders: true,
  // The hour (Philippine time, 0–23) heat check reminders go out.
  heatCheckReminderHour: 6,
  farrowingPrepDays: 7,
  taskReminderDays: 1,
  taskReminderMinutes: 15
};

// Requirement 20 — "1 day before" (1440 minutes) no longer exists as an
// option; any account with that value already stored (from before this
// change) reads back as the new default (15) instead, without a data
// migration. Every other stored value (including a future/unknown one) is
// left untouched. Duplicated (rather than imported) in
// notificationController.js/notificationScheduler.js per this project's
// per-controller convention. Exported here for unit testing.
const normalizeTaskReminderMinutes = (minutes) =>
  minutes === 1440 ? 15 : minutes;

// POST /api/users/profile — called once, immediately after Firebase Auth
// signup. Mirrors the Firestore `.set(profile)` (full overwrite, no merge)
// this replaces: ON CONFLICT (uid) DO UPDATE overwrites exactly the columns
// this endpoint has ever written (including created_at, matching the old
// behavior of resetting it on every call) — farm_id/language/
// notification_settings are never touched here either way, same as before.
const createUserProfile = async (req, res) => {
  try {
    // The uid always comes from the verified ID token — never the request body —
    // so a caller can only create/overwrite their own profile.
    const uid = req.user.uid;
    const { email, displayName, role, farmName } = req.body;

    if (!email || !displayName || !role) {
      return res.status(400).json({
        success: false,
        message: "email, displayName, and role are required."
      });
    }

    // Admin is never self-made: the Sow2Track team account is set in the
    // database (scripts/migrations/2026-10-19-admin.sql).
    const allowedRoles = ["Owner", "Caretaker"];

    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role."
      });
    }

    // Owner-only, optional: the farm name entered at signup, held here only
    // until ensureOwnerFarm's bootstrap consumes it when creating this
    // Owner's very first farm (see farmContext.js). Never used for
    // Caretaker/Admin signups, which have no farm of their own.
    const pendingFarmName =
      role === "Owner" && typeof farmName === "string" && farmName.trim()
        ? farmName.trim()
        : null;

    await pool.query(
      `INSERT INTO users (uid, email, display_name, role, pending_farm_name, created_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (uid) DO UPDATE SET
         email = EXCLUDED.email,
         display_name = EXCLUDED.display_name,
         role = CASE WHEN users.role = 'Admin' THEN users.role ELSE EXCLUDED.role END,
         pending_farm_name = EXCLUDED.pending_farm_name,
         created_at = EXCLUDED.created_at`,
      [uid, email, displayName, role, pendingFarmName]
    );

    res.status(201).json({
      success: true,
      message: "User profile created successfully."
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to create user profile."
    });
  }
};

// GET /api/users/me — returns the authenticated caller's own profile.
// Requires a valid Firebase ID token (verifyToken) but NOT any role; every
// signed-in user may read their own role/displayName. Reads the PostgreSQL
// users table — the same source roleMiddleware uses.
const getMyProfile = async (req, res) => {
  try {
    const uid = req.user.uid;

    const { rows } = await pool.query(`SELECT * FROM users WHERE uid = $1`, [uid]);
    const row = rows[0];

    if (!row) {
      return res.status(404).json({
        success: false,
        message: "User profile not found."
      });
    }

    res.json({
      success: true,
      user: {
        uid: row.uid || uid,
        email: row.email || null,
        displayName: row.display_name || null,
        role: row.role || null,
        language: row.language || "en",
        phone: row.phone || null,
        // Owners only: the backup email for being locked out.
        ...(row.role === "Owner" ? { recoveryEmail: row.recovery_email || null } : {}),
        // The guided tour: when it was first finished/skipped (null = show it
        // once by itself). Missing columns (migration not run yet) = seen.
        tourSeen: {
          web: tourSeenValue(row, "tour_seen_web"),
          phone: tourSeenValue(row, "tour_seen_phone")
        },
        // A merge, not `||`: an account that already saved SOME settings
        // (i.e. every pre-Phase-4G account) must still pick up defaults for
        // fields it has never saved — notably `taskReminderMinutes` — rather
        // than the all-or-nothing fallback returning its stored object as-is
        // with that field silently missing.
        notificationSettings: {
          ...DEFAULT_NOTIFICATION_SETTINGS,
          ...(row.notification_settings || {}),
          taskReminderMinutes: normalizeTaskReminderMinutes(
            (row.notification_settings || {}).taskReminderMinutes ??
              DEFAULT_NOTIFICATION_SETTINGS.taskReminderMinutes
          )
        }
      }
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to load user profile."
    });
  }
};

// PATCH /api/users/me — the caller updates their own selectable settings.
// `farmId` (the Owner's currently-selected farm), `displayName`, `email`,
// `language`, and `notificationSettings` are each optional and independent —
// send whichever one you're changing. At least one must be present.
//
// `email` here is a denormalised copy for the backend's own convenience —
// Firebase Auth is the actual source of truth for it. Firebase's
// verifyBeforeUpdateEmail flow doesn't change the Auth email until the user
// clicks the verification link in their inbox, and this project has no
// server-side webhook to catch that moment, so each client resyncs this copy
// on its next app load/login (see AuthProvider.tsx / AuthController's
// _resolveProfile) rather than the instant the client requests the change.
//
// `language`/`notificationSettings` are Phase 2 Preferences (matching the
// Figma Make prototype's AppContext.tsx) — persisted here instead of the
// prototype's localStorage so they follow the Owner across Web and Mobile.
// Neither triggers any actual behavior yet (no app-wide translation, no
// notification delivery) — see userController.js's DEFAULT_NOTIFICATION_SETTINGS.
//
// The farmId check-then-write below is not wrapped in a PostgreSQL
// transaction: it is the same non-transactional "validate, then write"
// pattern already used throughout this codebase (e.g. farmController.js's
// updateFarm, sowController.js's deleteSow) for a single caller updating
// their own single row — a farm being archived in the instant between the
// SELECT and the UPDATE is a harmless, self-healing race (farmContext.js's
// ensureOwnerFarm corrects an invalid/archived selection on the caller's next
// request), not a multi-row atomicity requirement a transaction exists for.
const updateMyProfile = async (req, res) => {
  try {
    const uid = req.user.uid;
    const { farmId, displayName, email, language, notificationSettings, phone, recoveryEmail } = req.body || {};

    if (
      farmId === undefined &&
      displayName === undefined &&
      email === undefined &&
      language === undefined &&
      notificationSettings === undefined &&
      phone === undefined &&
      recoveryEmail === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "farmId, displayName, email, language, notificationSettings, phone, or recoveryEmail is required."
      });
    }

    const setClauses = ["updated_at = now()"];
    const values = [];
    const result = {};

    if (farmId !== undefined) {
      if (typeof farmId !== "string" || !farmId.trim()) {
        return res.status(400).json({
          success: false,
          message: "farmId is required."
        });
      }

      const { rows: farmRows } = await pool.query(
        `SELECT owner_id, status FROM farms WHERE id = $1`,
        [farmId]
      );
      const farm = farmRows[0];

      if (!farm || farm.owner_id !== uid) {
        return res.status(404).json({
          success: false,
          message: "Farm not found."
        });
      }

      if (farm.status === "archived") {
        return res.status(409).json({
          success: false,
          message: "This farm has been archived. Select another farm."
        });
      }

      values.push(farmId);
      setClauses.push(`farm_id = $${values.length}`);
      result.farmId = farmId;
    }

    if (displayName !== undefined) {
      const trimmed = typeof displayName === "string" ? displayName.trim() : "";

      if (!trimmed) {
        return res.status(400).json({
          success: false,
          message: "displayName cannot be empty."
        });
      }

      values.push(trimmed);
      setClauses.push(`display_name = $${values.length}`);
      result.displayName = trimmed;
    }

    if (email !== undefined) {
      const trimmed = typeof email === "string" ? email.trim() : "";

      if (!trimmed) {
        return res.status(400).json({
          success: false,
          message: "email cannot be empty."
        });
      }

      values.push(trimmed);
      setClauses.push(`email = $${values.length}`);
      result.email = trimmed;
    }

    if (language !== undefined) {
      if (language !== "en" && language !== "tl") {
        return res.status(400).json({
          success: false,
          message: 'language must be "en" or "tl".'
        });
      }

      values.push(language);
      setClauses.push(`language = $${values.length}`);
      result.language = language;
    }

    if (notificationSettings !== undefined) {
      if (
        typeof notificationSettings !== "object" ||
        notificationSettings === null ||
        Array.isArray(notificationSettings)
      ) {
        return res.status(400).json({
          success: false,
          message: "notificationSettings must be an object."
        });
      }

      values.push(JSON.stringify(notificationSettings));
      setClauses.push(`notification_settings = $${values.length}`);
      result.notificationSettings = notificationSettings;
    }

    if (phone !== undefined) {
      const tidy = normalizePhone(phone);
      if (tidy === null) {
        return res.status(400).json({
          success: false,
          reason: "INVALID_PHONE",
          message: "Check the phone number — e.g. 0917 123 4567 or +63 917 123 4567."
        });
      }
      // One number, one account: whoever else answers it could pass as this
      // person when the team calls to confirm who's asking for help.
      if (tidy) {
        const { rows: phoneRows } = await pool.query(
          `SELECT 1 FROM users
            WHERE uid <> $1 AND regexp_replace(COALESCE(phone, ''), '\\D', '', 'g') = $2
            LIMIT 1`,
          [uid, tidy.replace(/\D/g, "")]
        );
        if (phoneRows.length) {
          return res.status(400).json({
            success: false,
            reason: "PHONE_IN_USE",
            message: "This number is saved on another Sow2Track account. Use a number only you answer."
          });
        }
      }
      values.push(tidy || null);
      setClauses.push(`phone = $${values.length}`);
      result.phone = tidy || null;
    }

    if (recoveryEmail !== undefined) {
      const { rows: meRows } = await pool.query(`SELECT role, email FROM users WHERE uid = $1`, [uid]);
      const me = meRows[0];
      if (!me || me.role !== "Owner") {
        return res.status(403).json({ success: false, message: "Only farm owners have a recovery email." });
      }
      const tidy = typeof recoveryEmail === "string" ? recoveryEmail.trim().toLowerCase() : "";
      if (tidy && !EMAIL_RE.test(tidy)) {
        return res.status(400).json({
          success: false,
          reason: "INVALID_RECOVERY_EMAIL",
          message: "Check the recovery email."
        });
      }
      if (tidy && tidy === String(me.email || "").trim().toLowerCase()) {
        return res.status(400).json({
          success: false,
          reason: "SAME_AS_LOGIN_EMAIL",
          message: "Use a different email from the one you log in with."
        });
      }
      // A caretaker of this Owner's farm could open it and pass as the Owner
      // when the team confirms who's asking for help.
      if (tidy) {
        const { rows: careRows } = await pool.query(
          `SELECT 1 FROM caretakers c
             JOIN farms f ON f.id = c.farm_id
             LEFT JOIN users cu ON cu.uid = c.caretaker_uid
            WHERE f.owner_id = $1 AND c.status IN ('active', 'pending')
              AND (lower(c.email) = $2 OR lower(COALESCE(cu.email, '')) = $2)
            LIMIT 1`,
          [uid, tidy]
        );
        if (careRows.length) {
          return res.status(400).json({
            success: false,
            reason: "RECOVERY_IS_CARETAKER",
            message: "This is your caretaker's login email. Use an email only you can open."
          });
        }
        // Someone else's login (another Owner, any role): they could open it.
        const { rows: loginRows } = await pool.query(
          `SELECT 1 FROM users WHERE uid <> $1 AND lower(email) = $2 LIMIT 1`,
          [uid, tidy]
        );
        if (loginRows.length) {
          return res.status(400).json({
            success: false,
            reason: "RECOVERY_IS_ANOTHER_LOGIN",
            message: "This email is used to log in to another Sow2Track account. Use an email only you can open."
          });
        }
      }
      values.push(tidy || null);
      setClauses.push(`recovery_email = $${values.length}`);
      result.recoveryEmail = tidy || null;
    }

    values.push(uid);
    await pool.query(
      `UPDATE users SET ${setClauses.join(", ")} WHERE uid = $${values.length}`,
      values
    );

    res.json({
      success: true,
      farmId: result.farmId,
      displayName: result.displayName,
      email: result.email,
      language: result.language,
      notificationSettings: result.notificationSettings,
      ...("phone" in result ? { phone: result.phone } : {}),
      ...("recoveryEmail" in result ? { recoveryEmail: result.recoveryEmail } : {})
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to update user profile."
    });
  }
};

/** A tour column as an ISO date, or null. A column that doesn't exist yet
 *  (the migration hasn't been run) counts as seen, so nothing pops up. */
function tourSeenValue(row, column) {
  if (!(column in row)) return "seen";
  const v = row[column];
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

// POST /api/users/me/tour-seen { platform: "web" | "phone" } — the guided tour
// was finished or skipped on this platform: don't show it by itself again.
// Only the first time is kept (replays from Settings don't change it).
const markTourSeen = async (req, res) => {
  const platform = req.body && req.body.platform;
  if (platform !== "web" && platform !== "phone") {
    return res.status(400).json({ success: false, message: "platform must be web or phone." });
  }
  const column = platform === "web" ? "tour_seen_web" : "tour_seen_phone";
  try {
    await pool.query(
      `UPDATE users SET ${column} = COALESCE(${column}, now()) WHERE uid = $1`,
      [req.user.uid]
    );
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save the tour." });
  }
};

module.exports = {
  normalizePhone,
  createUserProfile,
  getMyProfile,
  updateMyProfile,
  markTourSeen,
  tourSeenValue,
  // exported for unit tests (pure function — no database call)
  normalizeTaskReminderMinutes
};
