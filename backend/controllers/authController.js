const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const { getJwtSecret } = require("../middleware/auth");

// ── Helper: sign JWT with device info ─────────────────────────
const signToken = (id, deviceId = null) =>
  jwt.sign(
    { 
      id,
      deviceId: deviceId || crypto.randomBytes(4).toString("hex"),
      iat: Math.floor(Date.now() / 1000),
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  // "lax" works for local dev too — localhost:5173 and localhost:5000 are
  // different origins (different ports) but the SAME SITE as far as the
  // SameSite cookie attribute is concerned, so this cookie is sent on the
  // frontend's cross-port fetches as long as those fetches use
  // credentials: "include" (see frontend/src/services/api.js).
  sameSite: process.env.NODE_ENV === "production" ? "strict" : "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const sendToken = (user, statusCode, res) => {
  const token = signToken(user._id);

  // httpOnly cookie is now the PRIMARY auth transport for the web
  // frontend — it can't be read by JS, so it isn't a target for XSS
  // token theft the way localStorage was (see Fix #4 in HANDOFF.md).
  res.cookie("token", token, COOKIE_OPTS);

  // `token` is still included in the JSON body for non-browser API
  // clients (mobile apps, scripts, Postman, the test suite) that can't
  // rely on cookie jars. The web frontend intentionally ignores this
  // field and never persists it in localStorage/sessionStorage.
  res.status(statusCode).json({ token, user });
};

// ── POST /api/auth/register ───────────────────────────────────
exports.register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }
    if (password.length > 128) {
      return res
        .status(400)
        .json({ message: "Password is too long" });
    }

    const exists = await User.findOne({ email });
    if (exists) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const user = await User.create({ name, email, password });
    sendToken(user, 201, res);
  } catch (err) {
    next(err);
  }
};

// ── POST /api/auth/login ──────────────────────────────────────
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password required" });
    }

    const user = await User.findOne({ email }).select("+password +loginAttempts +lockUntil");
    
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Check if account is locked (after 5 failed attempts, lock for 30 min)
    if (user.lockUntil && user.lockUntil > Date.now()) {
      const minutes = Math.ceil((user.lockUntil - Date.now()) / 60000);
      return res.status(423).json({ 
        message: `Account temporarily locked. Try again in ${minutes} minute(s).`,
        locked: true,
      });
    }

    if (!(await user.comparePassword(password))) {
      // Increment failed login attempts
      user.loginAttempts = (user.loginAttempts || 0) + 1;
      if (user.loginAttempts >= 5) {
        user.lockUntil = Date.now() + 30 * 60 * 1000; // 30 min lock
        user.loginAttempts = 0;
      }
      await user.save();
      
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Reset login attempts on successful login
    user.loginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();

    sendToken(user, 200, res);
  } catch (err) {
    next(err);
  }
};

// ── GET /api/auth/me ──────────────────────────────────────────
exports.getMe = async (req, res) => {
  res.json(req.user);
};

// ── POST /api/auth/logout ─────────────────────────────────────
exports.logout = async (_req, res) => {
  res.clearCookie("token", { ...COOKIE_OPTS, maxAge: 0 });
  res.json({ message: "Logged out" });
};

// ── PUT /api/auth/profile ─────────────────────────────────────
exports.updateProfile = async (req, res, next) => {
  try {
    const allowedFields = ["name", "photo", "language", "phone", "bio", "currency", "travelStyle", "budgetLevel"];
    const updates = {};
    
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        // Sanitize string fields
        if (typeof req.body[field] === "string") {
          updates[field] = req.body[field].trim().slice(0, 500);
        } else {
          updates[field] = req.body[field];
        }
      }
    });

    if (req.body.interests !== undefined) {
      const allowedInterests = new Set(["food", "cafes", "culture", "nature", "nightlife", "shopping", "history", "arts", "family", "wellness", "local-life"]);
      if (!Array.isArray(req.body.interests) || req.body.interests.length > allowedInterests.size || req.body.interests.some((interest) => !allowedInterests.has(interest))) {
        return res.status(400).json({ message: "Choose valid interests." });
      }
      updates.interests = [...new Set(req.body.interests)];
    }

    // Don't allow email changes through profile update for security
    if (req.body.email && req.body.email !== req.user.email) {
      return res.status(400).json({ message: "Email cannot be changed directly" });
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    res.json(updated);
  } catch (err) {
    next(err);
  }
};

// ── PUT /api/auth/change-password ─────────────────────────────
exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select("+password");

    if (!(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }
    if (!newPassword || newPassword.length < 6) {
      return res
        .status(400)
        .json({ message: "New password must be at least 6 characters" });
    }
    if (newPassword.length > 128) {
      return res
        .status(400)
        .json({ message: "New password is too long" });
    }

    user.password = newPassword;
    await user.save();
    sendToken(user, 200, res);
  } catch (err) {
    next(err);
  }
};

// ── DELETE /api/auth/account ──────────────────────────────────
exports.deleteAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    await User.findByIdAndDelete(req.user._id);
    res.json({ message: "Account deleted successfully" });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/auth/forgot-password ────────────────────────────
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await User.findOne({ email });
    // Always return success to prevent email enumeration
    if (!user) {
      return res.json({ message: "If that email is registered, a reset link has been sent." });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    user.resetPasswordToken = crypto.createHash("sha256").update(resetToken).digest("hex");
    user.resetPasswordExpires = Date.now() + 60 * 60 * 1000; // 1 hour
    await user.save();

    // In production, send email here. For now, return the token for dev/testing.
    const response = { message: "If that email is registered, a reset link has been sent." };
    if (process.env.NODE_ENV !== "production") {
      response.resetToken = resetToken;
    }

    res.json(response);
  } catch (err) {
    next(err);
  }
};

// ── PUT /api/auth/reset-password/:token ───────────────────────
exports.resetPassword = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    if (!password) return res.status(400).json({ message: "Password is required" });
    if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });
    if (password.length > 128) return res.status(400).json({ message: "Password is too long" });

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    }).select("+password");

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired reset token" });
    }

    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    sendToken(user, 200, res);
  } catch (err) {
    next(err);
  }
};
