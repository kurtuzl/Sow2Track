const express = require("express");
const {
  getSows,
  getSowById,
  createSow,
  updateSow,
  deleteSow,
  getSowDeleteImpact,
  getMySows,
  getFarmVisibleSows,
  getFarmVisibleSowById
} = require("../controllers/sowController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Caretaker self-service — registered before the Owner-only `router.use`
// below so it never passes through that gate or `resolveFarm` (a
// Caretaker's farm comes from their own caretaker record, not from
// Owner-style farm resolution). Also registered before the Owner `/:id`
// route below so the literal path `/mine` is never captured as an `:id`.
//
// `/mine` keeps its original, unchanged meaning — "my assigned sows only".
// `/farm-visible(/:id)` is the new Phase 1 addition: every non-archived sow
// in the Caretaker's farm, VIEW-gated by farm membership alone, independent
// of assignment. Both static prefixes are registered ahead of the Owner-only
// `/:id` below so neither is ever captured as a sow id.
router.get("/mine", verifyToken, requireRole(["Caretaker"]), getMySows);
router.get("/farm-visible", verifyToken, requireRole(["Caretaker"]), getFarmVisibleSows);
router.get("/farm-visible/:id", verifyToken, requireRole(["Caretaker"]), getFarmVisibleSowById);

// Every route below requires a valid Firebase ID token and the Owner role,
// reusing the existing authentication and role middleware.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", getSows);
router.get("/:id/delete-impact", getSowDeleteImpact);
router.get("/:id", getSowById);
router.post("/", createSow);
router.patch("/:id", updateSow);
router.delete("/:id", deleteSow);

module.exports = router;
