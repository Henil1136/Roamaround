require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const mongoSanitize = require("express-mongo-sanitize");
const hpp = require("hpp");
const connectDB = require("./config/db");
const errorHandler = require("./middleware/errorHandler");
const rateLimit = require("./middleware/rateLimit");
const { getAvailablePort } = require("./utils/port");

// ── Validate required env vars on startup ──────────────────────
const DEFAULT_LOCAL_MONGODB_URI = "mongodb://localhost:27017/roamaround";
const DEFAULT_LOCAL_ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:5173",
];

const getAllowedOrigins = (env = process.env) => {
  const configuredOrigins = String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const isProduction = env.NODE_ENV === "production";

  if (isProduction && configuredOrigins.length === 0) {
    throw new Error("ALLOWED_ORIGINS must include the deployed frontend origin in production.");
  }

  const origins = configuredOrigins.length ? configuredOrigins : DEFAULT_LOCAL_ALLOWED_ORIGINS;
  return [...new Set(origins.map((origin) => {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error("ALLOWED_ORIGINS must contain comma-separated origin URLs.");
    }

    if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
      throw new Error("ALLOWED_ORIGINS entries must be origins without a path, query, or fragment.");
    }
    if (isProduction && parsed.protocol !== "https:") {
      throw new Error("ALLOWED_ORIGINS entries must use HTTPS in production.");
    }
    return parsed.origin;
  }))];
};

const validateEnvironment = (env = process.env) => {
  const nodeEnv = env.NODE_ENV || "development";

  const jwtSecret = env.JWT_SECRET?.trim();
  if (!jwtSecret || Buffer.byteLength(jwtSecret, "utf8") < 32) {
    throw new Error("JWT_SECRET must be set to a random value at least 32 characters long.");
  }

  if (nodeEnv === "production" && !env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be set before starting the app in production.");
  }

  if (nodeEnv === "production") getAllowedOrigins(env);

  if (nodeEnv !== "production" && !env.MONGODB_URI) {
    env.MONGODB_URI = DEFAULT_LOCAL_MONGODB_URI;
  }

  return env;
};

validateEnvironment(process.env);

// ── Route imports ──────────────────────────────────────────────
const authRoutes = require("./routes/auth");
const tripRoutes = require("./routes/trips");
const sharedRoutes      = require("./routes/shared");
const exploreRoutes = require("./routes/explore");
const assistantRoutes = require("./routes/assistant");

// MongoDB connects before the server accepts requests.
const app = express();

// ── Trust proxy (rate limiter gets real client IP) ────────────
app.set("trust proxy", 1);

// ── CORS allowed origins (used by both CSP and CORS middleware) ──
const isProduction = process.env.NODE_ENV === "production";
const allowedOrigins = getAllowedOrigins(process.env);

// ── Security headers ──────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'", ...(!isProduction ? ["http://localhost:*"] : []), ...allowedOrigins],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
    },
  },
}));

// ── CORS ───────────────────────────────────────────────────────

app.use(
  cors({
    origin: (origin, callback) => {
      const isLocalhost = !isProduction && /^https?:\/\/localhost(?::\d+)?$/i.test(origin || "");
      if (!origin || allowedOrigins.includes(origin) || isLocalhost) {
        callback(null, true);
      } else {
        callback(new Error(`CORS blocked: ${origin}`));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// ── Body parsers ───────────────────────────────────────────────
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// ── Cookie parser (reads the httpOnly JWT cookie set by /auth/login) ──
app.use(cookieParser());

// ── NoSQL injection sanitization ──────────────────────────────
app.use(mongoSanitize());

// ── HTTP parameter pollution protection ───────────────────────
app.use(hpp());

// ── General API rate limit ────────────────────────────────────
app.use("/api", rateLimit({ windowMs: 60 * 1000, max: 100 }));

// ── Health check (used by frontend api._check()) ───────────────
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    version: "2.0.0",
    name: "RoamAround API",
  });
});

// ── Serve frontend static files in production ─────────────────
if (process.env.NODE_ENV === "production") {
  const path = require("path");
  const frontendDist = path.join(__dirname, "..", "frontend", "dist");
  app.use(express.static(frontendDist));
}

// ── API Routes ─────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/trips", tripRoutes);
app.use("/api/shared",      sharedRoutes);
app.use("/api/explore", exploreRoutes);
app.use("/api/assistant", assistantRoutes);

// ── SPA fallback (production) — let React Router handle frontend routes ──
if (process.env.NODE_ENV === "production") {
  const path = require("path");
  app.use((req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(__dirname, "..", "frontend", "dist", "index.html"));
  });
}

// ── 404 catch-all ──────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// ── Central error handler ──────────────────────────────────────
app.use(errorHandler);

// ── Start server ───────────────────────────────────────────────
// Guarded so `require("./server")` in the test suite gets the Express
// app without also binding a real port (avoids EADDRINUSE + dangling
// open handles when supertest drives requests in-process).
if (require.main === module) {
  const preferredPort = Number(process.env.PORT || 5000);

  (async () => {
    try {
      if (process.env.NODE_ENV !== "test") await connectDB();
      const port = process.env.NODE_ENV === "production"
        ? preferredPort
        : await getAvailablePort(preferredPort, 20);
      const server = app.listen(port, () => {
        console.log(`\n🚀  RoamAround backend running on http://localhost:${port}`);
        console.log(`📋  Environment: ${process.env.NODE_ENV || "development"}`);
        console.log(`🔗  API base: http://localhost:${port}/api\n`);
      });

      // Handle race condition: port might be taken between check and listen
      server.on("error", async (err) => {
        if (err.code === "EADDRINUSE") {
          if (process.env.NODE_ENV === "production") {
            console.error(`Port ${port} is already in use.`);
            process.exit(1);
          }
          console.warn(`⚠️  Port ${port} is in use, trying another port...`);
          server.close();
          try {
            const nextPort = await getAvailablePort(port + 1, 20);
            const retryServer = app.listen(nextPort, () => {
              console.log(`\n🚀  RoamAround backend running on http://localhost:${nextPort}`);
              console.log(`📋  Environment: ${process.env.NODE_ENV || "development"}`);
              console.log(`🔗  API base: http://localhost:${nextPort}/api\n`);
            });
            setupGracefulShutdown(retryServer);
          } catch (retryErr) {
            console.error("❌ Failed to find available port:", retryErr.message);
            process.exit(1);
          }
        } else {
          throw err;
        }
      });

      const setupGracefulShutdown = (srv) => {
        const shutdown = async (signal) => {
          console.log(`\n${signal} received — shutting down gracefully...`);
          srv.close(() => {
            console.log("   HTTP server closed.");
            const mongoose = require("mongoose");
            mongoose.connection.close(false).then(() => {
              console.log("   MongoDB connection closed.");
              process.exit(0);
            });
          });
          setTimeout(() => {
            console.error("   Forced shutdown after timeout.");
            process.exit(1);
          }, 10000);
        };

        process.on("SIGTERM", () => shutdown("SIGTERM"));
        process.on("SIGINT", () => shutdown("SIGINT"));
      };

      setupGracefulShutdown(server);
    } catch (error) {
      console.error("❌ Failed to start backend server:", error.message);
      process.exit(1);
    }
  })();
}


module.exports = app;
module.exports.validateEnvironment = validateEnvironment;
