/**
 * Integration tests for Product CRUD, search by aliases, initial StockMovement,
 * rejection of direct stockQty edits, and soft deletion.
 */
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { Product } from "../models/Product.js";
import { Shop } from "../models/Shop.js";
import { StockMovement } from "../models/StockMovement.js";
import { User } from "../models/User.js";
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from "./testDb.js";

const TEST_SETUP_KEY = "super-secret-setup-key";
const TEST_JWT_SECRET = "test-jwt-secret-key-for-product-tests";

describe("Products API", () => {
  const app = createApp({
    clientUrl: "http://localhost:5173",
    jwtSecret: TEST_JWT_SECRET,
    setupKey: TEST_SETUP_KEY,
  });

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

  async function loginAsOwner() {
    const agent = request.agent(app);
    await agent.post("/api/auth/setup").send({
      setupKey: TEST_SETUP_KEY,
      email: "owner@example.com",
      password: "password123",
      shopName: "Madina Mart",
      phone: "0300-1234567",
    });
    return agent;
  }

  it("blocks unauthenticated access to /api/products", async () => {
    const res = await request(app).get("/api/products");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("creates product with initial stockQty and records a restock StockMovement", async () => {
    const agent = await loginAsOwner();

    const createRes = await agent.post("/api/products").send({
      name: "Soya Sauce",
      size: "700ml",
      category: "Sauces",
      aliases: ["soy sauce", "soya sos"],
      costPrice: 300,
      salePrice: 380,
      stockQty: 15,
      reorderLevel: 4,
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.product.stockQty).toBe(15);
    expect(createRes.body.product.aliases).toEqual(["soy sauce", "soya sos"]);

    const movements = await StockMovement.find({
      product: createRes.body.product._id,
    });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({
      type: "restock",
      qtyChange: 15,
      note: "initial stock",
    });
  });

  it("does not write a StockMovement when initial stockQty is 0", async () => {
    const agent = await loginAsOwner();

    const createRes = await agent.post("/api/products").send({
      name: "Basmati Rice",
      costPrice: 280,
      salePrice: 340,
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.product.stockQty).toBe(0);
    expect(await StockMovement.countDocuments()).toBe(0);
  });

  it("searches active products by alias and hides soft-deleted products by default", async () => {
    const agent = await loginAsOwner();

    const soyaRes = await agent.post("/api/products").send({
      name: "Soya Sauce",
      aliases: ["soy sauce", "soya sos"],
      costPrice: 300,
      salePrice: 380,
    });
    const chipsRes = await agent.post("/api/products").send({
      name: "Lays Classic",
      category: "Snacks",
      costPrice: 40,
      salePrice: 50,
    });

    const searchRes = await agent.get("/api/products?q=soya%20sos");
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.products).toHaveLength(1);
    expect(searchRes.body.products[0].name).toBe("Soya Sauce");

    const delRes = await agent.delete(
      `/api/products/${soyaRes.body.product._id}`
    );
    expect(delRes.status).toBe(200);
    expect(delRes.body.product.isActive).toBe(false);

    const activeList = await agent.get("/api/products");
    expect(activeList.status).toBe(200);
    expect(activeList.body.products).toHaveLength(1);
    expect(activeList.body.products[0]._id).toBe(chipsRes.body.product._id);

    const allList = await agent.get("/api/products?includeInactive=true");
    expect(allList.status).toBe(200);
    expect(allList.body.products).toHaveLength(2);
  });

  it("rejects direct stockQty updates on PATCH/PUT and allows metadata/price edits", async () => {
    const agent = await loginAsOwner();

    const created = await agent.post("/api/products").send({
      name: "Cooking Oil",
      costPrice: 480,
      salePrice: 530,
      stockQty: 10,
    });
    const productId = created.body.product._id as string;

    const badPatch = await agent.patch(`/api/products/${productId}`).send({
      stockQty: 999,
    });
    expect(badPatch.status).toBe(400);
    expect(badPatch.body.error.code).toBe("VALIDATION_ERROR");

    const goodPatch = await agent.patch(`/api/products/${productId}`).send({
      salePrice: 550,
      aliases: ["oil", "tel"],
    });
    expect(goodPatch.status).toBe(200);
    expect(goodPatch.body.product.salePrice).toBe(550);
    expect(goodPatch.body.product.stockQty).toBe(10);
    expect(goodPatch.body.product.aliases).toEqual(["oil", "tel"]);
  });
});
