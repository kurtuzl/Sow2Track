const express = require("express");
const {
  listAssessments,
  createAssessment,
  updateAssessment,
  deleteAssessment,
  getMyHealthAssessments,
  createMyAssessment,
  updateMyAssessment,
  getAssessmentHistory,
  getMyAssessmentHistory,
} = require("../controllers/healthAssessmentController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Caretaker self-service — registered before the Owner-only `router.use`
// below so it never passes through that gate or `resolveFarm`.
router.get("/mine", verifyToken, requireRole(["Caretaker"]), getMyHealthAssessments);
// Condition History for one gestation cycle (incl. undone assessments + task info).
router.get("/mine/history", verifyToken, requireRole(["Caretaker"]), getMyAssessmentHistory);
router.post("/mine", verifyToken, requireRole(["Caretaker"]), createMyAssessment);
router.patch("/mine/:id", verifyToken, requireRole(["Caretaker"]), updateMyAssessment);

// Every health-assessment route requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listAssessments);
router.get("/history", getAssessmentHistory);
router.post("/", createAssessment);
router.patch("/:id", updateAssessment);
router.delete("/:id", deleteAssessment);

module.exports = router;
