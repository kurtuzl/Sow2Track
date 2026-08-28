const express = require("express");
const {
  listSows,
  getSow,
  createSow,
  updateSow,
  deleteSow,
} = require("../controllers/sowController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

// Every sow route requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]));

router.get("/", listSows);
router.get("/:id", getSow);
router.post("/", createSow);
router.patch("/:id", updateSow);
router.delete("/:id", deleteSow);

module.exports = router;
