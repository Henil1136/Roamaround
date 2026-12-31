const express = require("express");
const router = express.Router();
const {
  register, login, getMe, updateProfile, changePassword, deleteAccount, logout,
  forgotPassword, resetPassword,
} = require("../controllers/authController");
const { protect } = require("../middleware/auth");
const { registerRules, loginRules, validate } = require("../middleware/validate");
const rateLimit = require("../middleware/rateLimit");

// Rate limit auth endpoints to prevent brute force while still allowing
// legitimate users to retry a failed sign-up or login a few times.
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60 });
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20 });

router.post("/register", registerLimiter, registerRules, validate, register);
router.post("/login", authLimiter, loginRules, validate, login);
router.post("/logout", logout);
router.get("/me", protect, getMe);
router.put("/profile", protect, updateProfile);
router.put("/change-password", protect, changePassword);
router.delete("/account", protect, deleteAccount);
router.post("/forgot-password", forgotPassword);
router.put("/reset-password/:token", resetPassword);

module.exports = router;
