const express = require("express");
const {
  listCaretakers,
  inviteCaretaker,
  resendInvitation,
  updateCaretaker,
  removeCaretaker,
} = require("../controllers/caretakerController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Every caretaker route requires a valid ID token and the Owner role. The
// Caretaker-side experience (accept/decline invitations, leave requests) is
// a separate, later phase — nothing here is reachable by a Caretaker account.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listCaretakers);
router.post("/", inviteCaretaker);
router.post("/:id/resend", resendInvitation);
router.patch("/:id", updateCaretaker);
router.delete("/:id", removeCaretaker);

module.exports = router;
