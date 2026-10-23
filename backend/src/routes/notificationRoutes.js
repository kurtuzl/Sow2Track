const express = require("express");
const {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getMyNotifications,
  markMyNotificationRead,
  markAllMyNotificationsRead,
} = require("../controllers/notificationController");
const { listUpcomingReminders, listMyUpcomingReminders } = require("../controllers/upcomingRemindersController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Caretaker self-service — registered before the Owner-only `router.use`
// below so these never pass through that gate or `resolveFarm` (a
// Caretaker's farm comes FROM their own caretaker record, not from
// Owner-style farm resolution). Phase 10.
router.get("/mine", verifyToken, requireRole(["Caretaker"]), getMyNotifications);
// The reminders ahead — the phone schedules them itself (on time, any hour).
router.get("/mine/upcoming", verifyToken, requireRole(["Caretaker"]), listMyUpcomingReminders);
router.post("/mine/:id/read", verifyToken, requireRole(["Caretaker"]), markMyNotificationRead);
router.post("/mine/read-all", verifyToken, requireRole(["Caretaker"]), markAllMyNotificationsRead);

// Every route below requires a valid ID token, the Owner role, and the
// active farm — identical gating to every other farm-scoped route
// (taskRoutes.js, breedingRoutes.js, ...).
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listNotifications);
router.get("/upcoming", listUpcomingReminders);
router.post("/:id/read", markNotificationRead);
router.post("/read-all", markAllNotificationsRead);

module.exports = router;
