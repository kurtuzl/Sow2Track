const { pool } = require("../config/postgres");

// Maps a PostgreSQL users row to the camelCase shape req.userProfile had
// when this read Firestore's users/{uid} document (userDoc.data()) — every
// downstream consumer (caretakerController.js/taskController.js/
// breedingController.js/healthAssessmentController.js/notificationController.js,
// plus the /owner-test debug route) reads camelCase fields such as
// req.userProfile.displayName/.email/.role. migratedFarmId is deliberately
// left out: it is PostgreSQL-only bookkeeping introduced by this project's
// migration itself (see farmContext.js), never a field the Firestore
// document had.
const serializeUserProfile = (row) => ({
  uid: row.uid,
  email: row.email,
  displayName: row.display_name,
  role: row.role,
  farmId: row.farm_id,
  pendingFarmName: row.pending_farm_name,
  language: row.language,
  notificationSettings: row.notification_settings,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const requireRole = (allowedRoles) => {
  return async (req, res, next) => {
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

      if (!allowedRoles.includes(row.role)) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to access this resource."
        });
      }

      req.userProfile = serializeUserProfile(row);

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
