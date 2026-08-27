const express = require("express");
const {
  getSows,
  getSowById,
  createSow
} = require("../controllers/sowController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

// Every sow route requires a valid Firebase ID token and the Owner role,
// reusing the existing authentication and role middleware.
router.use(verifyToken, requireRole(["Owner"]));

router.get("/", getSows);
router.get("/:id", getSowById);
router.post("/", createSow);

module.exports = router;
