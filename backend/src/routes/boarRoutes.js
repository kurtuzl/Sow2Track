const express = require("express");
const {
  getBoars,
  getBoarById,
  createBoar,
  updateBoar,
  deleteBoar
} = require("../controllers/boarController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Every boar route requires a valid Firebase ID token and the Owner role,
// reusing the existing authentication and role middleware (mirrors sowRoutes).
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", getBoars);
router.get("/:id", getBoarById);
router.post("/", createBoar);
router.patch("/:id", updateBoar);
router.delete("/:id", deleteBoar);

module.exports = router;
