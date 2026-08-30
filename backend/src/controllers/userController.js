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

module.exports = {
  createUserProfile,
  getMyProfile
};