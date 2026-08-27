const express = require("express");
const { listSows, getSow, createSow } = require("../controllers/sowController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

// Every sow route requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]));

router.get("/", listSows);
router.get("/:id", getSow);
router.post("/", createSow);

module.exports = router;
