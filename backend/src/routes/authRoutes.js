const express = require("express");
const { registerUser } = require("../controllers/authController");
const { checkResetEmail } = require("../controllers/resetCheckController");

const router = express.Router();

router.post("/register", registerUser);
// Forgot password: is this email a Sow2Track account? (limited per device)
router.post("/reset-check", checkResetEmail);

module.exports = router;
