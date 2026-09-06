const express = require("express");
const {
  listAssessments,
  createAssessment,
  updateAssessment,
  deleteAssessment,
} = require("../controllers/healthAssessmentController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

// Every health-assessment route requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]));

router.get("/", listAssessments);
router.post("/", createAssessment);
router.patch("/:id", updateAssessment);
router.delete("/:id", deleteAssessment);

module.exports = router;
