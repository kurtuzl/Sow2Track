const express = require("express");
const {
  listAccounts,
  getAccount,
  recordResetLink,
  signOutAccount,
  disableAccount,
  enableAccount,
  changeLoginEmail,
  issueCode,
  checkCode,
  listRequests,
  closeRequest,
  listActions
} = require("../controllers/adminController");
const { verifyToken } = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");

const router = express.Router();

// The Sow2Track team only — account help, never farm records.
router.use(verifyToken, requireRole(["Admin"]));

router.get("/accounts", listAccounts);
router.get("/accounts/:uid", getAccount);
router.post("/accounts/:uid/reset-link", recordResetLink);
router.post("/accounts/:uid/sign-out", signOutAccount);
router.post("/accounts/:uid/disable", disableAccount);
router.post("/accounts/:uid/enable", enableAccount);
router.post("/accounts/:uid/change-email", changeLoginEmail);
router.post("/accounts/:uid/code", issueCode);
router.post("/accounts/:uid/code/check", checkCode);
router.get("/requests", listRequests);
router.post("/requests/:id/close", closeRequest);
router.get("/actions", listActions);

module.exports = router;
