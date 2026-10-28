const express = require("express");
const {
  listBreedings,
  createBreeding,
  updateBreeding,
  confirmPregnancy,
  markUnsuccessful,
  undoUnsuccessful,
  markPregnancyLost,
  confirmMyPregnancy,
  markMyUnsuccessful,
  rebreed,
  deleteBreeding,
  farrowBreeding,
  setFarrowingHandler,
  deleteFarrowingRecord,
  getMyBreedings,
  farrowMyBreeding,
  recordWeaning,
  recordMyWeaning,
  clearWeaning,
  markPigletsSold,
  undoPigletsSold,
} = require("../controllers/breedingController");
const {
  listChecks,
  recordCheck,
  deleteCheck,
  listMyChecks,
  recordMyCheck,
  undoMyCheck,
} = require("../controllers/pregnancyCheckController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Caretaker self-service — registered before the Owner-only `router.use`
// below so it never passes through that gate or `resolveFarm`.
router.get("/mine", verifyToken, requireRole(["Caretaker"]), getMyBreedings);
router.post("/mine/:id/farrow", verifyToken, requireRole(["Caretaker"]), farrowMyBreeding);
router.post("/mine/:id/wean", verifyToken, requireRole(["Caretaker"]), recordMyWeaning);
// Heat checks on the caretaker's own sows — the Owner decides.
router.get("/mine/pregnancy-checks", verifyToken, requireRole(["Caretaker"]), listMyChecks);
router.post("/mine/:id/pregnancy-checks", verifyToken, requireRole(["Caretaker"]), recordMyCheck);
// Their own check, within 5 minutes (Undo).
router.delete("/mine/pregnancy-checks/:checkId", verifyToken, requireRole(["Caretaker"]), undoMyCheck);
// Only with the Owner's "decide pregnancy" switch on.
router.post("/mine/:id/confirm", verifyToken, requireRole(["Caretaker"]), confirmMyPregnancy);
router.post("/mine/:id/unsuccessful", verifyToken, requireRole(["Caretaker"]), markMyUnsuccessful);

// Every route below requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listBreedings);
router.get("/pregnancy-checks", listChecks);
router.delete("/pregnancy-checks/:checkId", deleteCheck);
router.post("/:id/pregnancy-checks", recordCheck);
router.post("/", createBreeding);
router.patch("/:id", updateBreeding);
router.post("/:id/confirm", confirmPregnancy);
router.post("/:id/unsuccessful", markUnsuccessful);
router.post("/:id/undo-unsuccessful", undoUnsuccessful);
// A confirmed pregnancy that ended before farrowing.
router.post("/:id/lost", markPregnancyLost);
router.post("/:id/rebreed", rebreed);
router.post("/:id/farrow", farrowBreeding);
router.post("/:id/wean", recordWeaning);
router.delete("/:id/wean", clearWeaning);
router.post("/:id/piglets-sold", markPigletsSold);
router.delete("/:id/piglets-sold", undoPigletsSold);
router.post("/:id/farrowing-handler", setFarrowingHandler);
router.delete("/:id/farrow", deleteFarrowingRecord);
router.delete("/:id", deleteBreeding);

module.exports = router;
