const express = require("express");
const {
  getSows,
  getSowById,
  createSow,
  updateSow,
  deleteSow,
  getMySows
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
router.get("/mine", verifyToken, requireRole(["Caretaker"]), getMySows);

// Every route below requires a valid Firebase ID token and the Owner role,
// reusing the existing authentication and role middleware.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", getSows);
router.get("/:id", getSowById);
router.post("/", createSow);
router.patch("/:id", updateSow);
router.delete("/:id", deleteSow);

module.exports = router;
