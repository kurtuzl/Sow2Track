const express = require("express");
const {
  createUserProfile,
  getMyProfile
} = require("../controllers/userController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

router.post("/profile", verifyToken, createUserProfile);

// Auth required, no role required — a user reading their own profile/role.
router.get("/me", verifyToken, getMyProfile);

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