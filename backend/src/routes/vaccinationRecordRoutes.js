const express = require("express");
const {
  listPreviousPlans,
  applyPreviousPlan,
  listLinkableRecords,
  listRecords,
  getMyRecords,
  createRecord,
  createMyRecord,
  updateRecord,
  updateMyRecord,
  completeRecord,
  completeMyRecord,
  undoRecord,
  undoMyRecord,
  deleteRecord,
  deleteMyRecord,
} = require("../controllers/vaccinationRecordController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Caretaker self-service — registered before the Owner-only `router.use`
// below so it never passes through that gate or `resolveFarm` (mirrors
// healthAssessmentRoutes.js / taskRoutes.js's own `/mine` pattern).
router.get("/mine", verifyToken, requireRole(["Caretaker"]), getMyRecords);
router.post("/mine", verifyToken, requireRole(["Caretaker"]), createMyRecord);
router.patch("/mine/:id", verifyToken, requireRole(["Caretaker"]), updateMyRecord);
router.post("/mine/:id/complete", verifyToken, requireRole(["Caretaker"]), completeMyRecord);
router.post("/mine/:id/undo", verifyToken, requireRole(["Caretaker"]), undoMyRecord);
router.delete("/mine/:id", verifyToken, requireRole(["Caretaker"]), deleteMyRecord);

// Every route below requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listRecords);
router.get("/linkable", listLinkableRecords);
// "Use last cycle's plan" for sows pregnant again.
router.get("/previous-plans", listPreviousPlans);
router.post("/previous-plans/:breedingId", applyPreviousPlan);
router.post("/", createRecord);
router.patch("/:id", updateRecord);
router.post("/:id/complete", completeRecord);
router.post("/:id/undo", undoRecord);
router.delete("/:id", deleteRecord);

module.exports = router;
