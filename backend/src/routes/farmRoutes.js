const express = require("express");
const {
  listFarms,
  createFarm,
  updateFarm,
  deleteFarm,
  backfillFarms,
} = require("../controllers/farmController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

// Every farm route requires a valid Firebase ID token and the Owner role.
// (Caretaker/Admin are out of scope for this feature.)
router.use(verifyToken, requireRole(["Owner"]));

router.get("/", listFarms);
router.post("/", createFarm);
router.patch("/:id", updateFarm);
router.delete("/:id", deleteFarm);
router.post("/backfill", backfillFarms);

module.exports = router;
