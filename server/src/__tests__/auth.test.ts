/**
 * Integration tests for owner setup, atomic concurrency protection, login, logout, and /me.
 */
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { Shop } from "../models/Shop.js";
import { User } from "../models/User.js";
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from "./testDb.js";

const TEST_SETUP_KEY = "super-secret-setup-key";
const TEST_JWT_SECRET = "test-jwt-secret-key-for-auth-tests";

describe("Auth API", () => {
  const app = createApp({
    clientUrl: "http://localhost:5173",
    jwtSecret: TEST_JWT_SECRET,
    setupKey: TEST_SETUP_KEY,
  });

  beforeAll(async () => {
    await startTestDatabase();
    await Promise.all([User.syncIndexes(), Shop.syncIndexes()]);
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  const validSetupPayload = {
    setupKey: TEST_SETUP_KEY,
    email: "owner@example.com",
    password: "password123",
    shopName: "Madina Mart",
    phone: "0300-1234567",
  };

  it("rejects setup with invalid setupKey", async () => {
    const res = await request(app).post("/api/auth/setup").send({
      ...validSetupPayload,
      setupKey: "wrong-key",
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    expect(await User.countDocuments()).toBe(0);
  });

  it("creates first owner and shop on valid setup, sets cookie, and blocks second setup", async () => {
    const first = await request(app).post("/api/auth/setup").send(validSetupPayload);

    expect(first.status).toBe(201);
    expect(first.body.user.email).toBe("owner@example.com");
    expect(first.body.user.passwordHash).toBeUndefined();
    expect(first.body.shop.name).toBe("Madina Mart");
    expect(first.headers["set-cookie"]).toBeDefined();

    const second = await request(app).post("/api/auth/setup").send({
      ...validSetupPayload,
      email: "second@example.com",
    });

    expect(second.status).toBe(403);
    expect(second.body.error.code).toBe("SETUP_ALREADY_COMPLETED");
    expect(await User.countDocuments()).toBe(1);
  });

  it("allows only one owner when two setup requests arrive concurrently", async () => {
    const [res1, res2] = await Promise.all([
      request(app).post("/api/auth/setup").send({
        ...validSetupPayload,
        email: "first@example.com",
      }),
      request(app).post("/api/auth/setup").send({
        ...validSetupPayload,
        email: "second@example.com",
      }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 403]);
    expect(await User.countDocuments()).toBe(1);
    expect(await Shop.countDocuments()).toBe(1);
  });

  it("supports login, /me with cookie, invalid password rejection, and logout", async () => {
    await request(app).post("/api/auth/setup").send(validSetupPayload);

    const unauthMe = await request(app).get("/api/auth/me");
    expect(unauthMe.status).toBe(401);

    const badLogin = await request(app).post("/api/auth/login").send({
      email: "owner@example.com",
      password: "wrong-password",
    });
    expect(badLogin.status).toBe(401);

    const agent = request.agent(app);
    const loginRes = await agent.post("/api/auth/login").send({
      email: "owner@example.com",
      password: "password123",
    });
    expect(loginRes.status).toBe(200);

    const meRes = await agent.get("/api/auth/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe("owner@example.com");
    expect(meRes.body.shop.name).toBe("Madina Mart");

    const logoutRes = await agent.post("/api/auth/logout");
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await agent.get("/api/auth/me");
    expect(afterLogoutMe.status).toBe(401);
  });
});
