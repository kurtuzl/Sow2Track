const express = require("express");
const {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} = require("../controllers/notificationController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Every notification route requires a valid ID token, the Owner role, and the
// active farm — identical gating to every other farm-scoped route
// (taskRoutes.js, breedingRoutes.js, ...). The Caretaker role has no farm
// access anywhere in this backend yet (see the Phase 4 checkpoint report), so
// there is nothing Caretaker-specific to add here.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listNotifications);
router.post("/:id/read", markNotificationRead);
router.post("/read-all", markAllNotificationsRead);

module.exports = router;
