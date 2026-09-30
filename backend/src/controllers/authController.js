const { logFirestoreError } = require("../utils/logFirestoreError");
const { getAuth } = require("firebase-admin/auth");

const auth = getAuth();

const registerUser = async (req, res) => {
  try {
    const { email, password, displayName } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required."
      });
    }

    const user = await auth.createUser({
      email,
      password,
      displayName: displayName || undefined
    });

    res.status(201).json({
      success: true,
      message: "User registered successfully.",
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName
      }
    });
  } catch (error) {
    logFirestoreError(error);

    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  registerUser
};