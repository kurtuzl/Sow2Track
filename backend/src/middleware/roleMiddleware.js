const { db } = require("../config/firebase");

const requireRole = (allowedRoles) => {
  return async (req, res, next) => {
    try {
      const uid = req.user.uid;

      const userDoc = await db.collection("users").doc(uid).get();

      if (!userDoc.exists) {
        return res.status(404).json({
          success: false,
          message: "User profile not found."
        });
      }

      const userData = userDoc.data();

      if (!allowedRoles.includes(userData.role)) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to access this resource."
        });
      }

      req.userProfile = userData;

      next();
    } catch (error) {
      console.error(error);

      res.status(500).json({
        success: false,
        message: "Failed to verify user role."
      });
    }
  };
};

module.exports = {
  requireRole
};