/**
 * Integration tests for owner tools and POST /api/chat/owner using FakeLLMProvider.
 */
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FakeLLMProvider } from "../ai/provider/fake.js";
import { createOwnerTools } from "../ai/tools/owner/index.js";
import { createApp } from "../app.js";
import { ChatLog } from "../models/ChatLog.js";
import { Product } from "../models/Product.js";
import { Return } from "../models/Return.js";
import { Sale } from "../models/Sale.js";
import { Shop } from "../models/Shop.js";
import { User } from "../models/User.js";
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from "./testDb.js";

const TEST_SETUP_KEY = "super-secret-setup-key";
const TEST_JWT_SECRET = "test-jwt-secret-key-for-owner-chat";

describe("Owner Chatbot & Tools", () => {
  beforeAll(async () => {
    await startTestDatabase();
    await Promise.all([
      User.syncIndexes(),
      Shop.syncIndexes(),
      Product.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  it("blocks unauthenticated requests to POST /api/chat/owner", async () => {
    const app = createApp({
      clientUrl: "http://localhost:5173",
      jwtSecret: TEST_JWT_SECRET,
      setupKey: TEST_SETUP_KEY,
      llmProvider: new FakeLLMProvider([]),
    });

    const res = await request(app)
      .post("/api/chat/owner")
      .send({ message: "Low stock items" });

    expect(res.status).toBe(401);
  });

  it("executes all 8 owner tools against real services and analytics", async () => {
    const [lays, soya] = await Promise.all([
      Product.create({
        name: "Lays Classic",
        size: "50g",
        aliases: ["lays chips"],
        costPrice: 40,
        salePrice: 50,
        stockQty: 5,
        reorderLevel: 10,
      }),
      Product.create({
        name: "Soya Sauce",
        size: "300ml",
        aliases: ["soy sauce"],
        costPrice: 150,
        salePrice: 200,
        stockQty: 20,
        reorderLevel: 5,
      }),
    ]);

    const sale = await Sale.create({
      items: [
        {
          product: lays._id,
          name: "Lays Classic (50g)",
          qty: 28,
          unitPrice: 50,
          unitCost: 40,
        },
      ],
      totalAmount: 1400,
      totalCost: 1120,
    });

    await Return.create({
      sale: sale._id,
      product: lays._id,
      productName: "Lays Classic (50g)",
      qty: 2,
      reason: "Damaged packet",
      restocked: false,
    });

    const tools = createOwnerTools({
      lowStockDaysThreshold: 7,
      reorderCoverDays: 14,
    });
    const byName = new Map(tools.map((t) => [t.definition.name, t]));

    const stockRes = await byName
      .get("getStock")!
      .validateAndExecute({ productName: "lays chips" });
    expect(stockRes.ok).toBe(true);
    expect(stockRes.result).toMatchObject({
      matches: [expect.objectContaining({ name: "Lays Classic", stockQty: 5 })],
    });

    const lowRes = await byName.get("listLowStock")!.validateAndExecute({});
    expect(lowRes.ok).toBe(true);
    expect(lowRes.result).toMatchObject({ count: 1 });

    const forecastRes = await byName
      .get("predictStockout")!
      .validateAndExecute({ days: 7 });
    expect(forecastRes.ok).toBe(true);
    expect(forecastRes.result).toMatchObject({
      count: 1,
      items: [expect.objectContaining({ name: "Lays Classic" })],
    });

    const topRes = await byName
      .get("topSellers")!
      .validateAndExecute({ period: "7d", limit: 5 });
    expect(topRes.ok).toBe(true);
    expect(topRes.result).toMatchObject({
      items: [expect.objectContaining({ soldQty: 28 })],
    });

    const retRes = await byName
      .get("mostReturned")!
      .validateAndExecute({ period: "30d", limit: 5 });
    expect(retRes.ok).toBe(true);
    expect(retRes.result).toMatchObject({
      items: [expect.objectContaining({ returnedQty: 2 })],
    });

    const profitRes = await byName
      .get("profitSummary")!
      .validateAndExecute({ period: "today" });
    expect(profitRes.ok).toBe(true);
    expect(profitRes.result).toMatchObject({ profit: 280, revenue: 1400 });

    const trendRes = await byName
      .get("demandTrend")!
      .validateAndExecute({ productName: "lays", period: "7d" });
    expect(trendRes.ok).toBe(true);
    expect(trendRes.result).toMatchObject({
      product: expect.objectContaining({ name: "Lays Classic" }),
      points: [expect.objectContaining({ soldQty: 28 })],
    });

    const reorderRes = await byName
      .get("reorderSuggestions")!
      .validateAndExecute({});
    expect(reorderRes.ok).toBe(true);
    expect(reorderRes.result).toMatchObject({
      count: 1,
      items: [expect.objectContaining({ name: "Lays Classic", suggestedQty: 23 })],
    });

    // Silence unused var lint while keeping second product seeded
    expect(soya.name).toBe("Soya Sauce");
  });

  it("handles POST /api/chat/owner end-to-end with FakeLLMProvider and logs ChatLog", async () => {
    const fakeProvider = new FakeLLMProvider([
      {
        toolCalls: [
          { id: "c1", name: "getStock", args: { productName: "Lays" } },
        ],
      },
      {
        text: "Lays Classic ke 5 packets bache hain (reorder level 10 hai).",
      },
    ]);

    const app = createApp({
      clientUrl: "http://localhost:5173",
      jwtSecret: TEST_JWT_SECRET,
      setupKey: TEST_SETUP_KEY,
      llmProvider: fakeProvider,
    });

    const agent = request.agent(app);
    await agent.post("/api/auth/setup").send({
      setupKey: TEST_SETUP_KEY,
      email: "owner@example.com",
      password: "password123",
      shopName: "Madina Mart",
      phone: "0300-1234567",
    });

    await agent.post("/api/products").send({
      name: "Lays Classic",
      size: "50g",
      aliases: ["lays"],
      costPrice: 40,
      salePrice: 50,
      stockQty: 5,
      reorderLevel: 10,
    });

    const chatRes = await agent.post("/api/chat/owner").send({
      message: "Lays chips kitni bachi hain?",
    });

    expect(chatRes.status).toBe(200);
    expect(chatRes.body).toEqual({
      reply: "Lays Classic ke 5 packets bache hain (reorder level 10 hai).",
      toolsCalled: ["getStock"],
      usedFallback: false,
    });

    // Verify system prompt includes shop name and tool definitions were supplied
    expect(fakeProvider.calls[0]?.system).toContain("Madina Mart");
    expect(fakeProvider.calls[0]?.tools).toHaveLength(8);

    const logs = await ChatLog.find({ channel: "owner" });
    expect(logs).toHaveLength(1);
    expect(logs[0]?.toolsCalled).toEqual(["getStock"]);
  });

  it("validates request payload on POST /api/chat/owner", async () => {
    const app = createApp({
      clientUrl: "http://localhost:5173",
      jwtSecret: TEST_JWT_SECRET,
      setupKey: TEST_SETUP_KEY,
      llmProvider: new FakeLLMProvider([]),
    });

    const agent = request.agent(app);
    await agent.post("/api/auth/setup").send({
      setupKey: TEST_SETUP_KEY,
      email: "owner@example.com",
      password: "password123",
      shopName: "Madina Mart",
      phone: "0300-1234567",
    });

    const badRes = await agent.post("/api/chat/owner").send({ message: "   " });
    expect(badRes.status).toBe(400);
    expect(badRes.body.error.code).toBe("VALIDATION_ERROR");
  });
});
