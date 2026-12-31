const jwt = require("jsonwebtoken");
const { promisify } = require("util");
const User = require("../models/User");

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("JWT_SECRET must be set to a random value at least 32 characters long.");
  }
  return secret;
};

// ── Protect: require valid JWT ────────────────────────────────
const protect = async (req, res, next) => {
  try {
    let token;

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.split(" ")[1];
    } else if (req.cookies?.token) {
      // Primary path for the web frontend: httpOnly cookie set by
      // authController.sendToken(). The Authorization header above is
      // kept for non-browser API clients (mobile, scripts, tests).
      token = req.cookies.token;
    }

    if (!token) {
      return res.status(401).json({ message: "Not authorized — no token" });
    }

    // Validate token structure
    const parts = token.split(".");
    if (parts.length !== 3) {
      return res.status(401).json({ message: "Invalid token format" });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    
    // Verify token hasn't been issued too far in the future (clock skew)
    const iat = decoded.iat * 1000;
    if (iat > Date.now() + 60000) {
      return res.status(401).json({ message: "Token issued in the future" });
    }

    req.user = await User.findById(decoded.id).select("-password");

    if (!req.user) {
      return res.status(401).json({ message: "User not found" });
    }

    // Check if user is still active
    if (!req.user.isActive && req.user.isActive !== undefined) {
      return res.status(401).json({ message: "Account has been deactivated" });
    }

    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Token expired, please login again" });
    }
    if (err.name === "JsonWebTokenError") {
      return res.status(401).json({ message: "Invalid token" });
    }
    return res.status(401).json({ message: "Authentication failed" });
  }
};

// ── Optional auth (doesn't block, just sets req.user if token valid) ─
const optionalAuth = async (req, res, next) => {
  try {
    let token;
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.split(" ")[1];
    } else if (req.cookies?.token) {
      token = req.cookies.token;
    }
    if (token) {
      const decoded = jwt.verify(token, getJwtSecret());
      req.user = await User.findById(decoded.id).select("-password");
    }
  } catch {
    // Silently continue without user
  }
  next();
};

// ── Admin only ────────────────────────────────────────────────
const adminOnly = (req, res, next) => {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
};

module.exports = { protect, optionalAuth, adminOnly, getJwtSecret };
