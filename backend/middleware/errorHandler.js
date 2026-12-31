// Central error handler — placed after all routes
const errorHandler = (err, req, res, next) => {
  console.error("❗ Error:", err.message);
  if (process.env.NODE_ENV === "development") {
    console.error(err.stack);
  }

  const isProd = process.env.NODE_ENV === "production";

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(400).json({ message: `${field} already exists` });
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ message: messages.join(", ") });
  }

  // Mongoose cast error (bad ObjectId)
  if (err.name === "CastError") {
    return res.status(400).json({ message: "Invalid ID format" });
  }

  // JWT errors
  if (err.name === "JsonWebTokenError") {
    return res.status(401).json({ message: "Invalid token" });
  }
  if (err.name === "TokenExpiredError") {
    return res.status(401).json({ message: "Token expired" });
  }

  res.status(err.statusCode || 500).json({
    message: isProd ? "Internal server error" : err.message || "Internal server error",
  });
};

module.exports = errorHandler;
