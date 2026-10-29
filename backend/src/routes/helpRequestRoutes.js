const express = require("express");
const { createHelpRequest } = require("../controllers/helpRequestController");

const router = express.Router();

// Login page → "Request help from the team". No login: the person can't get in.
router.post("/", createHelpRequest);

module.exports = router;
