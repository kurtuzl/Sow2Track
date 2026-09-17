const { db } = require("../config/firebase");

const createUserProfile = async (req, res) => {
  try {
    // The uid always comes from the verified ID token — never the request body —
    // so a caller can only create/overwrite their own profile.
    const uid = req.user.uid;
    const { email, displayName, role } = req.body;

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

    await db.collection("users").doc(uid).set({
      uid,
      email,
      displayName,
      role,
      createdAt: new Date()
    });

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
        role: data.role || null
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
// `farmId` (the Owner's currently-selected farm), `displayName`, and `email`
// are each optional and independent — send whichever one you're changing. At
// least one must be present.
//
// `email` here is a denormalised copy for the backend's own convenience —
// Firebase Auth is the actual source of truth for it. Firebase's
// verifyBeforeUpdateEmail flow doesn't change the Auth email until the user
// clicks the verification link in their inbox, and this project has no
// server-side webhook to catch that moment, so each client resyncs this copy
// on its next app load/login (see AuthProvider.tsx / AuthController's
// _resolveProfile) rather than the instant the client requests the change.
const updateMyProfile = async (req, res) => {
  try {
    const uid = req.user.uid;
    const { farmId, displayName, email } = req.body || {};

    if (farmId === undefined && displayName === undefined && email === undefined) {
      return res.status(400).json({
        success: false,
        message: "farmId, displayName, or email is required."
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

    await db.collection("users").doc(uid).set(updates, { merge: true });

    res.json({
      success: true,
      farmId: updates.farmId,
      displayName: updates.displayName,
      email: updates.email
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