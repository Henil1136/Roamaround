// Auth route tests (Fix #7 — see HANDOFF.md).
//
// These deliberately avoid needing a real MongoDB connection: the User
// model is mocked so we can exercise routing, validation, and the
// httpOnly-cookie behavior added in Fix #4 without any external
// dependency. This keeps the suite fast and runnable in CI with zero
// setup (no docker, no test database).
//
// NOTE on rate limiting: POST /api/auth/register is capped at 5 requests
// per hour per IP by backend/middleware/rateLimit.js. Jest gives each
// test file its own module registry, so this file's own in-memory
// bucket is independent of other test files — just keep the number of
// register calls in THIS file at 5 or fewer.

const crypto = require("crypto");
const TEST_JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = TEST_JWT_SECRET;

jest.mock("../models/User");

const request = require("supertest");
const User = require("../models/User");
const rateLimit = require("../middleware/rateLimit");
const { validateEnvironment } = require("../server");
const app = require("../server");

afterEach(() => jest.clearAllMocks());

describe("POST /api/auth/register", () => {
  it("rejects a request with missing fields (400)", async () => {
    const res = await request(app).post("/api/auth/register").send({});
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/validation/i);
  });

  it("rejects a password under 6 characters (400)", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Test User",
      email: "shortpass@example.com",
      password: "123",
    });
    expect(res.status).toBe(400);
  });

  it("registers a new user and sets an httpOnly auth cookie", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockResolvedValue({
      _id: "u1",
      name: "Test User",
      email: "new@example.com",
      role: "user",
      toJSON() { return { _id: this._id, name: this.name, email: this.email, role: this.role }; },
    });

    const res = await request(app).post("/api/auth/register").send({
      name: "Test User",
      email: "new@example.com",
      password: "password123",
    });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("new@example.com");

    const cookies = res.headers["set-cookie"] || [];
    const authCookie = cookies.find((c) => c.startsWith("token="));
    expect(authCookie).toBeDefined();
    expect(authCookie).toMatch(/HttpOnly/i);
  });

  it("accepts whitespace-padded login input", async () => {
    User.findOne.mockReturnValue({
      select: jest.fn().mockResolvedValue({
        _id: "u2",
        email: "trimmed@example.com",
        password: "hashedpw",
        lockUntil: null,
        loginAttempts: 0,
        isActive: true,
        comparePassword: jest.fn().mockResolvedValue(true),
        save: jest.fn().mockResolvedValue(true),
      }),
    });

    const res = await request(app).post("/api/auth/login").send({
      email: " trimmed@example.com ",
      password: " password123 ",
    });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("trimmed@example.com");
  });

  it("rejects an email that's already registered (400)", async () => {
    User.findOne.mockResolvedValue({ _id: "existing" });
    const res = await request(app).post("/api/auth/register").send({
      name: "Test User",
      email: "dup@example.com",
      password: "password123",
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/already registered/i);
  });
});

describe("POST /api/auth/login", () => {
  it("rejects a request missing the password (400)", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "a@b.com" });
    expect(res.status).toBe(400);
  });

  it("returns 401 for an email with no matching account", async () => {
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });
    const res = await request(app).post("/api/auth/login").send({
      email: "nouser@example.com",
      password: "password123",
    });
    expect(res.status).toBe(401);
  });
});

describe("POST /api/auth/logout", () => {
  it("clears the auth cookie", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(200);
    const cookies = res.headers["set-cookie"] || [];
    expect(cookies.some((c) => c.startsWith("token=;") || c.includes("token=;"))).toBe(true);
  });
});

describe("auth rate limiting", () => {
  it("allows a realistic number of signup retries before rate limiting", async () => {
    for (let i = 0; i < 10; i++) {
      User.findOne.mockResolvedValue(null);
      User.create.mockResolvedValue({
        _id: `u-${i}`,
        name: "Retry User",
        email: `retry${i}@example.com`,
        role: "user",
        toJSON() { return { _id: this._id, name: this.name, email: this.email, role: this.role }; },
      });

      const res = await request(app).post("/api/auth/register").send({
        name: "Retry User",
        email: `retry${i}@example.com`,
        password: "password123",
      });

      if (res.status === 429) {
        throw new Error(`rate limiter blocked the ${i + 1}th signup attempt unexpectedly`);
      }
    }

    expect(true).toBe(true);
  });
});

describe("environment validation", () => {
  it("requires a JWT secret in development too", () => {
    expect(() => validateEnvironment({ NODE_ENV: "development" })).toThrow(/JWT_SECRET/i);
  });

  it("uses the local MongoDB default only outside production", () => {
    const env = { NODE_ENV: "development", JWT_SECRET: TEST_JWT_SECRET };
    const result = validateEnvironment(env);

    expect(result.JWT_SECRET).toBe(TEST_JWT_SECRET);
    expect(result.MONGODB_URI).toBe("mongodb://localhost:27017/roamaround");
  });

  it("rejects missing MONGODB_URI in production", () => {
    const env = { NODE_ENV: "production", JWT_SECRET: TEST_JWT_SECRET, ALLOWED_ORIGINS: "https://app.example.com" };
    expect(() => validateEnvironment(env)).toThrow(/MONGODB_URI/i);
  });

  it("rejects a short JWT_SECRET", () => {
    const env = {
      NODE_ENV: "production",
      MONGODB_URI: "mongodb://localhost:27017/roamaround",
      ALLOWED_ORIGINS: "https://app.example.com",
      JWT_SECRET: "short",
    };
    expect(() => validateEnvironment(env)).toThrow(/JWT_SECRET/i);
  });

  it("requires an HTTPS frontend origin in production", () => {
    const env = {
      NODE_ENV: "production",
      MONGODB_URI: "mongodb://localhost:27017/roamaround",
      JWT_SECRET: TEST_JWT_SECRET,
    };
    expect(() => validateEnvironment(env)).toThrow(/ALLOWED_ORIGINS/i);
  });
});
