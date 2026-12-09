/**
 * Tests for health route, error shape, and Phase 1 environment validation.
 */
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { parseEnv } from "../config/env.js";

describe("GET /api/health", () => {
  const app = createApp({
    clientUrl: "http://localhost:5173",
    jwtSecret: "test-jwt-secret",
  });

  it("returns 200 with ok status and database state", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: "ok",
      database: "disconnected",
    });
    expect(typeof response.body.timestamp).toBe("string");
  });

  it("returns consistent 404 error shape for unknown routes", async () => {
    const response = await request(app).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Route GET /api/does-not-exist not found",
      },
    });
  });
});

describe("parseEnv (Phase 1)", () => {
  const validBaseEnv: NodeJS.ProcessEnv = {
    PORT: "4000",
    MONGODB_URI: "mongodb://localhost:27017/test-db",
    JWT_SECRET: "test-jwt-secret",
    CLIENT_URL: "http://localhost:5173",
  };

  it("passes when Phase 1 required vars are set and optional Phase 3/5 vars are omitted or empty", () => {
    const parsed = parseEnv({
      ...validBaseEnv,
      LLM_PROVIDER: "gemini",
      LLM_API_KEY: "",
      LLM_MODEL: "",
      SEED_OWNER_PASSWORD: "",
    });

    expect(parsed.PORT).toBe(4000);
    expect(parsed.CLIENT_URL).toBe("http://localhost:5173");
    expect(parsed.LLM_API_KEY).toBeUndefined();
    expect(parsed.LLM_MODEL).toBeUndefined();
    expect(parsed.SEED_OWNER_PASSWORD).toBeUndefined();
    expect(parsed.LOW_STOCK_DAYS_THRESHOLD).toBe(7);
    expect(parsed.REORDER_COVER_DAYS).toBe(14);
    expect(parsed.PUBLIC_CHAT_RATE_LIMIT).toBe(20);
  });

  it("fails fast when MONGODB_URI or JWT_SECRET is missing", () => {
    expect(() =>
      parseEnv({
        PORT: "4000",
        CLIENT_URL: "http://localhost:5173",
      })
    ).toThrow(/MONGODB_URI/);
  });

  it("fails fast when CLIENT_URL is not a valid URL", () => {
    expect(() =>
      parseEnv({
        ...validBaseEnv,
        CLIENT_URL: "not-a-url",
      })
    ).toThrow(/CLIENT_URL/);
  });
});
