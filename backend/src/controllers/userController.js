const { db } = require("../config/firebase");

// Phase 2 Preferences defaults — match the Figma Make prototype's
// AppContext.tsx exactly (farrowingPrepDays: 7, all toggles default on).
// taskOverdueTiming/sowAttentionTiming are fixed "Immediately" in the
// prototype's own UI (no control to change them), so they are not stored as
// variable preference data.
//
// `taskReminderDays` is frozen/legacy (Phase 2) — never read by current
// reminder logic, kept only so old stored values aren't destroyed. Task
// Reminder timing is now `taskReminderMinutes` (Phase 4G), replacing the old
// 1/2/3-day picker with a fixed offset list (0/15/30/60/120/1440 minutes).
// Its default of 1440 ("1 day before") is also what every pre-Phase-4G
// account falls back to, since none of them has ever saved this new field —
// see getMyProfile's merge below for why that fallback actually reaches them.
const DEFAULT_NOTIFICATION_SETTINGS = {
  farrowingReminders: true,
  taskReminders: true,
  sowAttentionAlerts: true,
  caretakerActivity: true,
  farrowingPrepDays: 7,
  taskReminderDays: 1,
  taskReminderMinutes: 1440
};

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

    const allowedRoles = ["Owner", "Caretaker", "Admin"];

    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role."
      });
    }

    const profile = {
      uid,
      email,
      displayName,
      role,
      createdAt: new Date()
    };

    // Owner-only, optional: the farm name entered at signup, held here only
    // until ensureOwnerFarm's bootstrap consumes it when creating this
    // Owner's very first farm (see farmContext.js). Never used for
    // Caretaker/Admin signups, which have no farm of their own.
    if (role === "Owner" && typeof farmName === "string" && farmName.trim()) {
      profile.pendingFarmName = farmName.trim();
    }

    await db.collection("users").doc(uid).set(profile);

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
// signed-in user may read their own role/displayName. Reads the existing
// Firestore users/{uid} document — the same source roleMiddleware uses.
const getMyProfile = async (req, res) => {
  try {
    const uid = req.user.uid;

    const userDoc = await db.collection("users").doc(uid).get();

    if (!userDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "User profile not found."
      });
    }

    const data = userDoc.data();

    res.json({
      success: true,
      user: {
        uid: data.uid || uid,
        email: data.email || null,
        displayName: data.displayName || null,
        role: data.role || null,
        language: data.language || "en",
        // A merge, not `||`: an account that already saved SOME settings
        // (i.e. every pre-Phase-4G account) must still pick up defaults for
        // fields it has never saved — notably `taskReminderMinutes` — rather
        // than the all-or-nothing fallback returning its stored object as-is
        // with that field silently missing.
        notificationSettings: {
          ...DEFAULT_NOTIFICATION_SETTINGS,
          ...(data.notificationSettings || {})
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
const updateMyProfile = async (req, res) => {
  try {
    const uid = req.user.uid;
    const { farmId, displayName, email, language, notificationSettings } = req.body || {};

    if (
      farmId === undefined &&
      displayName === undefined &&
      email === undefined &&
      language === undefined &&
      notificationSettings === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "farmId, displayName, email, language, or notificationSettings is required."
      });
    }

    const updates = { updatedAt: new Date() };

    if (farmId !== undefined) {
      if (typeof farmId !== "string" || !farmId.trim()) {
        return res.status(400).json({
          success: false,
          message: "farmId is required."
        });
      }

      const farmSnap = await db.collection("farms").doc(farmId).get();

      if (!farmSnap.exists || farmSnap.data().ownerId !== uid) {
        return res.status(404).json({
          success: false,
          message: "Farm not found."
        });
      }

      if (farmSnap.data().status === "archived") {
        return res.status(409).json({
          success: false,
          message: "This farm has been archived. Select another farm."
        });
      }

      updates.farmId = farmId;
    }

    if (displayName !== undefined) {
      const trimmed = typeof displayName === "string" ? displayName.trim() : "";

      if (!trimmed) {
        return res.status(400).json({
          success: false,
          message: "displayName cannot be empty."
        });
      }

      updates.displayName = trimmed;
    }

    if (email !== undefined) {
      const trimmed = typeof email === "string" ? email.trim() : "";

      if (!trimmed) {
        return res.status(400).json({
          success: false,
          message: "email cannot be empty."
        });
      }

      updates.email = trimmed;
    }

    if (language !== undefined) {
      if (language !== "en" && language !== "tl") {
        return res.status(400).json({
          success: false,
          message: 'language must be "en" or "tl".'
        });
      }

      updates.language = language;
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

      updates.notificationSettings = notificationSettings;
    }

    await db.collection("users").doc(uid).set(updates, { merge: true });

    res.json({
      success: true,
      farmId: updates.farmId,
      displayName: updates.displayName,
      email: updates.email,
      language: updates.language,
      notificationSettings: updates.notificationSettings
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to update user profile."
    });
  }
};

module.exports = {
  createUserProfile,
  getMyProfile,
  updateMyProfile
};