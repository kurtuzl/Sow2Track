const express = require("express");
const {
  listCaretakers,
  inviteCaretaker,
  resendInvitation,
  updateCaretaker,
  removeCaretaker,
  declineLeaveRequest,
  getMyCaretakerRecord,
  acceptInvitation,
  declineInvitation,
  requestLeaveFarm,
  cancelLeaveRequest,
} = require("../controllers/caretakerController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Caretaker self-service — registered before the Owner-only `router.use`
// below so these never pass through that gate or `resolveFarm` (a
// Caretaker's farm comes FROM their own record, not from Owner-style farm
// resolution).
router.get("/me", verifyToken, requireRole(["Caretaker"]), getMyCaretakerRecord);
router.post("/me/accept", verifyToken, requireRole(["Caretaker"]), acceptInvitation);
router.post("/me/decline", verifyToken, requireRole(["Caretaker"]), declineInvitation);
// Phase 9 — leave-farm request/cancel, self-service.
router.post("/me/leave", verifyToken, requireRole(["Caretaker"]), requestLeaveFarm);
router.delete("/me/leave", verifyToken, requireRole(["Caretaker"]), cancelLeaveRequest);

// Every route below requires a valid ID token and the Owner role. Nothing
// here is reachable by a Caretaker account.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listCaretakers);
router.post("/", inviteCaretaker);
router.post("/:id/resend", resendInvitation);
router.patch("/:id", updateCaretaker);
router.delete("/:id", removeCaretaker);
// Phase 9 — decline a pending leave request (approve reuses DELETE /:id above).
router.post("/:id/leave/decline", declineLeaveRequest);

module.exports = router;
