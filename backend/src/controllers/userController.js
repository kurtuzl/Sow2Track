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

module.exports = {
  createUserProfile
};