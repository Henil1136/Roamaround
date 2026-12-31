// Trip route tests (Fix #7 — see HANDOFF.md). Same no-real-DB approach
// as tests/auth.test.js: User and Trip are both mocked so `protect` and
// the trip controller can run against a fake authenticated user.

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = require("crypto").randomBytes(32).toString("hex");

jest.mock("../models/User");
jest.mock("../models/Trip");

const jwt = require("jsonwebtoken");
const request = require("supertest");
const User = require("../models/User");
const Trip = require("../models/Trip");
const app = require("../server");

const FAKE_USER = { _id: "u1", name: "Test User", email: "test@example.com", role: "user", isActive: true };

// A validly-signed token for FAKE_USER — auth here is "real" (goes
// through actual jwt.verify), only the DB lookups inside protect() and
// the controllers are mocked.
const validToken = () => jwt.sign({ id: FAKE_USER._id, iat: Math.floor(Date.now() / 1000) }, process.env.JWT_SECRET);

beforeEach(() => {
  User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(FAKE_USER) });
});
afterEach(() => jest.clearAllMocks());

describe("GET /api/trips (auth guard)", () => {
  it("rejects requests with no token (401)", async () => {
    const res = await request(app).get("/api/trips");
    expect(res.status).toBe(401);
  });

  it("rejects a malformed token (401)", async () => {
    const res = await request(app).get("/api/trips").set("Authorization", "Bearer not-a-jwt");
    expect(res.status).toBe(401);
  });

  it("rejects a well-formed but invalid token (401)", async () => {
    const res = await request(app).get("/api/trips").set("Authorization", "Bearer a.b.c");
    expect(res.status).toBe(401);
  });

  it("accepts a valid Bearer token and returns the user's trips", async () => {
    Trip.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([{ _id: "t1", name: "Bali Trip" }]) });
    const res = await request(app).get("/api/trips").set("Authorization", `Bearer ${validToken()}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].name).toBe("Bali Trip");
  });

  it("also accepts the auth cookie set by /auth/login (Fix #4)", async () => {
    Trip.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([]) });
    const res = await request(app).get("/api/trips").set("Cookie", [`token=${validToken()}`]);
    expect(res.status).toBe(200);
  });
});

describe("POST /api/trips", () => {
  it("rejects a trip with no name (400)", async () => {
    const res = await request(app)
      .post("/api/trips")
      .set("Authorization", `Bearer ${validToken()}`)
      .send({ description: "missing a name" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/name is required/i);
  });

  it("creates a trip for the authenticated user", async () => {
    Trip.create.mockResolvedValue({ _id: "t2", name: "Kyoto Trip", user: FAKE_USER._id });
    const res = await request(app)
      .post("/api/trips")
      .set("Authorization", `Bearer ${validToken()}`)
      .send({ name: "Kyoto Trip" });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Kyoto Trip");
    expect(Trip.create).toHaveBeenCalledWith(expect.objectContaining({ user: FAKE_USER._id, name: "Kyoto Trip" }));
  });
});
