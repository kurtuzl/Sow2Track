const express = require("express");
const { createUserProfile } = require("../controllers/userController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

router.post("/profile", verifyToken, createUserProfile);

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