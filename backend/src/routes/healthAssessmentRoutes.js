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
  getAssessmentPhotos,
  getMyAssessmentPhotos,
} = require("../controllers/healthAssessmentController");
const {
  getRecheck,
  getMyRecheck,
  scheduleRecheck,
  scheduleMyRecheck,
} = require("../controllers/assessmentRecheckController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Caretaker self-service — registered before the Owner-only `router.use`
// below so it never passes through that gate or `resolveFarm`.
router.get("/mine", verifyToken, requireRole(["Caretaker"]), getMyHealthAssessments);
// Condition History for one gestation cycle (incl. undone assessments + task info).
router.get("/mine/history", verifyToken, requireRole(["Caretaker"]), getMyAssessmentHistory);
// One assessment's photos — lists send only the count.
router.get("/mine/:id/photos", verifyToken, requireRole(["Caretaker"]), getMyAssessmentPhotos);
router.post("/mine", verifyToken, requireRole(["Caretaker"]), createMyAssessment);
router.patch("/mine/:id", verifyToken, requireRole(["Caretaker"]), updateMyAssessment);
// Schedule recheck — a follow-up Health Assessment task for her own sow.
router.get("/mine/:id/recheck", verifyToken, requireRole(["Caretaker"]), getMyRecheck);
router.post("/mine/:id/recheck", verifyToken, requireRole(["Caretaker"]), scheduleMyRecheck);

// Every health-assessment route requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listAssessments);
router.get("/history", getAssessmentHistory);
router.get("/:id/photos", getAssessmentPhotos);
router.post("/", createAssessment);
router.patch("/:id", updateAssessment);
router.delete("/:id", deleteAssessment);
router.get("/:id/recheck", getRecheck);
router.post("/:id/recheck", scheduleRecheck);

module.exports = router;
