const express = require("express");
const {
  listTasks,
  createTask,
  updateTask,
  completeTask,
  reopenTask,
  deleteTask,
} = require("../controllers/taskController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { resolveFarm } = require("../middleware/farmMiddleware");

const router = express.Router();

// Every task route requires a valid ID token and the Owner role.
router.use(verifyToken, requireRole(["Owner"]), resolveFarm);

router.get("/", listTasks);
router.post("/", createTask);
router.patch("/:id", updateTask);
router.post("/:id/complete", completeTask);
router.post("/:id/reopen", reopenTask);
router.delete("/:id", deleteTask);

module.exports = router;
