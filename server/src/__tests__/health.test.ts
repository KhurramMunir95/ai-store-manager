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

describe("parseEnv (Phase 5)", () => {
  const validBaseEnv: NodeJS.ProcessEnv = {
    PORT: "4000",
    MONGODB_URI: "mongodb://localhost:27017/test-db",
    JWT_SECRET: "test-jwt-secret",
    CLIENT_URL: "http://localhost:5173",
    LLM_PROVIDER: "gemini",
    LLM_API_KEY: "test-gemini-api-key",
    LLM_MODEL: "gemini-2.5-flash",
  };

  it("passes when required Phase 5 vars are set and SEED_OWNER_PASSWORD is omitted", () => {
    const parsed = parseEnv({
      ...validBaseEnv,
      SEED_OWNER_PASSWORD: "",
    });

    expect(parsed.PORT).toBe(4000);
    expect(parsed.CLIENT_URL).toBe("http://localhost:5173");
    expect(parsed.LLM_PROVIDER).toBe("gemini");
    expect(parsed.LLM_API_KEY).toBe("test-gemini-api-key");
    expect(parsed.LLM_MODEL).toBe("gemini-2.5-flash");
    expect(parsed.SEED_OWNER_PASSWORD).toBeUndefined();
    expect(parsed.LOW_STOCK_DAYS_THRESHOLD).toBe(7);
    expect(parsed.REORDER_COVER_DAYS).toBe(14);
    expect(parsed.PUBLIC_CHAT_RATE_LIMIT).toBe(20);
  });

  it("fails fast when MONGODB_URI or LLM_API_KEY is missing", () => {
    expect(() =>
      parseEnv({
        PORT: "4000",
        CLIENT_URL: "http://localhost:5173",
        JWT_SECRET: "test-jwt-secret",
        LLM_PROVIDER: "gemini",
        LLM_MODEL: "gemini-2.5-flash",
      })
    ).toThrow(/MONGODB_URI|LLM_API_KEY/);
  });

  it("fails fast when LLM_API_KEY or LLM_MODEL is blank", () => {
    expect(() =>
      parseEnv({
        ...validBaseEnv,
        LLM_API_KEY: "",
      })
    ).toThrow(/LLM_API_KEY/);

    expect(() =>
      parseEnv({
        ...validBaseEnv,
        LLM_MODEL: "",
      })
    ).toThrow(/LLM_MODEL/);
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
