const express = require("express");
const {
  listBreedings,
  createBreeding,
  updateBreeding,
  confirmPregnancy,
  markUnsuccessful,
  rebreed,
  deleteBreeding,
  farrowBreeding,
  deleteFarrowingRecord,
  getMyBreedings,
  farrowMyBreeding,
} = require("../controllers/breedingController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Caretaker self-service — registered before the Owner-only `router.use`
// below so it never passes through that gate or `resolveFarm`.
router.get("/mine", verifyToken, requireRole(["Caretaker"]), getMyBreedings);
router.post("/mine/:id/farrow", verifyToken, requireRole(["Caretaker"]), farrowMyBreeding);

// Every route below requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listBreedings);
router.post("/", createBreeding);
router.patch("/:id", updateBreeding);
router.post("/:id/confirm", confirmPregnancy);
router.post("/:id/unsuccessful", markUnsuccessful);
router.post("/:id/rebreed", rebreed);
router.post("/:id/farrow", farrowBreeding);
router.delete("/:id/farrow", deleteFarrowingRecord);
router.delete("/:id", deleteBreeding);

module.exports = router;
