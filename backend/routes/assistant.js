const express = require("express");
const { protect } = require("../middleware/auth");
const rateLimit = require("../middleware/rateLimit");
const { chat } = require("../controllers/assistantController");

const router = express.Router();
router.use(protect);
router.post("/chat", rateLimit({ windowMs: 60 * 1000, max: 10 }), chat);

module.exports = router;
