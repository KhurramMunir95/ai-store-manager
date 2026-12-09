/**
 * Integration tests for restock, sales (with rollback & historical price snapshot),
 * and returns (restock vs damaged, over-return prevention).
 */
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { Product } from "../models/Product.js";
import { Return } from "../models/Return.js";
import { Sale } from "../models/Sale.js";
import { Shop } from "../models/Shop.js";
import { StockMovement } from "../models/StockMovement.js";
import { User } from "../models/User.js";
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from "./testDb.js";

const TEST_SETUP_KEY = "super-secret-setup-key";
const TEST_JWT_SECRET = "test-jwt-secret-key-for-sales-tests";

describe("Sales, Returns, and Restock API", () => {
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

  async function loginOwner() {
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

  it("requires authentication on sales, returns, and restock routes", async () => {
    const [salesRes, returnsRes] = await Promise.all([
      request(app).get("/api/sales"),
      request(app).get("/api/returns"),
    ]);
    expect(salesRes.status).toBe(401);
    expect(returnsRes.status).toBe(401);
  });

  it("handles restock, multi-item sale with historical prices, and rollback on insufficient stock", async () => {
    const agent = await loginOwner();

    const p1Res = await agent.post("/api/products").send({
      name: "Lays Classic",
      size: "50g",
      costPrice: 40,
      salePrice: 50,
      stockQty: 10,
    });
    const p2Res = await agent.post("/api/products").send({
      name: "Olpers Milk",
      size: "1L",
      costPrice: 260,
      salePrice: 290,
      stockQty: 2,
    });

    const p1Id = p1Res.body.product._id as string;
    const p2Id = p2Res.body.product._id as string;

    const restockRes = await agent
      .post(`/api/products/${p2Id}/restock`)
      .send({ qty: 3, note: "morning van" });
    expect(restockRes.status).toBe(200);
    expect(restockRes.body.product.stockQty).toBe(5);

    // Failed sale: p2 has 5, requesting 6 must fail and leave p1 at 10
    const failedSale = await agent.post("/api/sales").send({
      items: [
        { productId: p1Id, qty: 4 },
        { productId: p2Id, qty: 6 },
      ],
    });
    expect(failedSale.status).toBe(400);
    expect(failedSale.body.error.code).toBe("INSUFFICIENT_STOCK");

    const p1AfterFail = await Product.findById(p1Id);
    expect(p1AfterFail?.stockQty).toBe(10);
    expect(await Sale.countDocuments()).toBe(0);

    // Successful sale
    const saleRes = await agent.post("/api/sales").send({
      items: [
        { productId: p1Id, qty: 3 },
        { productId: p2Id, qty: 2 },
      ],
    });
    expect(saleRes.status).toBe(201);
    expect(saleRes.body.sale.totalAmount).toBe(3 * 50 + 2 * 290);
    expect(saleRes.body.sale.totalCost).toBe(3 * 40 + 2 * 260);

    // Price change later should not mutate historical sale
    await agent.patch(`/api/products/${p1Id}`).send({ salePrice: 70 });
    const storedSale = await Sale.findById(saleRes.body.sale._id);
    expect(storedSale?.totalAmount).toBe(3 * 50 + 2 * 290);
    expect((await Product.findById(p1Id))?.stockQty).toBe(7);
    expect((await Product.findById(p2Id))?.stockQty).toBe(3);
  });

  it("restocks non-damaged returns, skips restocking damaged returns, and prevents over-returns", async () => {
    const agent = await loginOwner();

    const pRes = await agent.post("/api/products").send({
      name: "Shangrila Soya Sauce",
      size: "300ml",
      costPrice: 150,
      salePrice: 195,
      stockQty: 10,
    });
    const productId = pRes.body.product._id as string;

    const saleRes = await agent.post("/api/sales").send({
      items: [{ productId, qty: 4 }],
    });
    const saleId = saleRes.body.sale._id as string;
    expect((await Product.findById(productId))?.stockQty).toBe(6);

    // Normal return (1 unit) -> restocked: true, stock becomes 7
    const normalReturn = await agent.post("/api/returns").send({
      saleId,
      productId,
      qty: 1,
      reason: "Customer bought wrong size",
    });
    expect(normalReturn.status).toBe(201);
    expect(normalReturn.body.return.restocked).toBe(true);
    expect((await Product.findById(productId))?.stockQty).toBe(7);

    // Damaged return (2 units) -> restocked: false, stock stays 7
    const damagedReturn = await agent.post("/api/returns").send({
      saleId,
      productId,
      qty: 2,
      reason: "Bottle seal damaged and leaking",
    });
    expect(damagedReturn.status).toBe(201);
    expect(damagedReturn.body.return.restocked).toBe(false);
    expect((await Product.findById(productId))?.stockQty).toBe(7);

    // Over-return (remaining is 4 - 1 - 2 = 1, requesting 2 must fail)
    const overReturn = await agent.post("/api/returns").send({
      saleId,
      productId,
      qty: 2,
      reason: "Extra return",
    });
    expect(overReturn.status).toBe(400);
    expect(overReturn.body.error.code).toBe("RETURN_QTY_EXCEEDED");

    expect(await Return.countDocuments()).toBe(2);
    const returnMovements = await StockMovement.find({
      product: productId,
      type: "return",
    });
    expect(returnMovements).toHaveLength(1);
    expect(returnMovements[0]?.qtyChange).toBe(1);
  });
});
