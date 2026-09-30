const { db } = require("../config/firebase");

// Firestore's gRPC status code for RESOURCE_EXHAUSTED (quota exceeded) — same
// condition jobs/notificationScheduler.js's cooldown handles for its own
// background ticks. This middleware runs on every authenticated request
// (a completely separate trigger from the scheduler's setInterval), so during
// a quota outage it was an independent source of a full stack trace printed
// per request — the scheduler's cooldown has no visibility into this code
// path at all. Only this specific error gets the quiet, one-line treatment;
// every other error here still logs in full, unchanged.
const isQuotaExhausted = (error) => Boolean(error) && error.code === 8;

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
      if (isQuotaExhausted(error)) {
        console.warn("Firestore quota exhausted while verifying user role.");
      } else {
        console.error(error);
      }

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