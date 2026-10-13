const express = require("express");
const {
  listCaretakers,
  inviteCaretaker,
  resendInvitation,
  setCarePermission,
  setPregnancyPermission,
  removeCaretaker,
  declineLeaveRequest,
  getMyCaretakerRecord,
  acceptInvitation,
  declineInvitation,
  getMyCaretakerRecordById,
  acceptInvitationById,
  declineInvitationById,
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
// Phase 12 — act on ONE SPECIFIC invitation by id (notification-tap flow).
// Registered after the literal /me/* routes above so a real caretaker doc id
// never collides with "accept"/"decline"/"leave" as a path segment.
router.get("/me/:id", verifyToken, requireRole(["Caretaker"]), getMyCaretakerRecordById);
router.post("/me/:id/accept", verifyToken, requireRole(["Caretaker"]), acceptInvitationById);
router.post("/me/:id/decline", verifyToken, requireRole(["Caretaker"]), declineInvitationById);

// Every route below requires a valid ID token and the Owner role. Nothing
// here is reachable by a Caretaker account.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listCaretakers);
router.post("/", inviteCaretaker);
router.post("/:id/resend", resendInvitation);
// Care Planning switch (Caretaker Details → Responsibilities).
router.patch("/:id/care-permission", setCarePermission);
router.patch("/:id/pregnancy-permission", setPregnancyPermission);
router.delete("/:id", removeCaretaker);
// Phase 9 — decline a pending leave request (approve reuses DELETE /:id above).
router.post("/:id/leave/decline", declineLeaveRequest);
// (The former PATCH /:id/farrowing-permission route was removed — assigning a
// sow now makes its caretaker responsible for its farrowing; see
// utils/caretakerAccess.js.)

module.exports = router;
