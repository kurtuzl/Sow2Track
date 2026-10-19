const express = require("express");
const {
  listTasks,
  createTask,
  updateTask,
  completeTask,
  reopenTask,
  deleteTask,
  getMyTasks,
  completeMyTask,
  saveMyCompletionNote,
  reopenMyTask,
  createMyTask,
  updateMyTask,
  deleteMyTask,
  listCaretakerManagementTasks,
} = require("../controllers/taskController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Caretaker self-service — registered before the Owner-only `router.use`
// below so it never passes through that gate or `resolveFarm` (mirrors
// sowRoutes.js's `/mine`). A Caretaker's farm comes from their own caretaker
// record, not Owner-style farm resolution.
router.get("/mine", verifyToken, requireRole(["Caretaker"]), getMyTasks);
router.post("/mine", verifyToken, requireRole(["Caretaker"]), createMyTask);
router.patch("/mine/:id", verifyToken, requireRole(["Caretaker"]), updateMyTask);
router.delete("/mine/:id", verifyToken, requireRole(["Caretaker"]), deleteMyTask);
router.post("/mine/:id/complete", verifyToken, requireRole(["Caretaker"]), completeMyTask);
router.patch("/mine/:id/note", verifyToken, requireRole(["Caretaker"]), saveMyCompletionNote);
router.post("/mine/:id/reopen", verifyToken, requireRole(["Caretaker"]), reopenMyTask);

// Every task route below requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listTasks);
router.get("/caretaker-management", listCaretakerManagementTasks);
router.post("/", createTask);
router.patch("/:id", updateTask);
router.post("/:id/complete", completeTask);
router.post("/:id/reopen", reopenTask);
router.delete("/:id", deleteTask);

module.exports = router;
