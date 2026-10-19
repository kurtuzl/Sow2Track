const express = require("express");
const {
  createUserProfile,
  getMyProfile,
  updateMyProfile
} = require("../controllers/userController");
const { savePushToken, deletePushToken } = require("../controllers/pushTokenController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

router.post("/profile", verifyToken, createUserProfile);

// This phone's push device ID: saved after sign-in, removed on log out.
router.post("/push-token", verifyToken, savePushToken);
router.delete("/push-token", verifyToken, deletePushToken);

// Auth required, no role required — a user reading their own profile/role.
router.get("/me", verifyToken, getMyProfile);

// Auth + Owner or Caretaker — every signed-in user may update their own
// selectable settings (displayName/email/language/notificationSettings).
// `farmId` is Owner-specific in practice, but updateMyProfile already scopes
// it to farms the caller owns (404 otherwise), so widening this role check
// needs no handler change — a Caretaker sending farmId simply 404s.
router.patch("/me", verifyToken, requireRole(["Owner", "Caretaker"]), updateMyProfile);

router.get("/protected-test", verifyToken, (req, res) => {
  res.json({
    success: true,
    message: "Authentication is working!",
    user: req.user
  });
});

router.get(
  "/owner-test",
  verifyToken,
  requireRole(["Owner"]),
  (req, res) => {
    res.json({
      success: true,
      message: "Owner access is working!",
      user: req.userProfile
    });
  }
);

module.exports = router;