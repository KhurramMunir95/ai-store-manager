/**
 * Unit and Supertest integration tests for analytics functions and /api/analytics/* routes.
 */
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  getDemandTrend,
  getLowStockProducts,
  getMostReturned,
  getProfitSummary,
  getReorderSuggestions,
  getStockoutForecast,
  getTopSellers,
  resolvePeriodRange,
} from "../analytics/index.js";
import { createApp } from "../app.js";
import { Product } from "../models/Product.js";
import { Return } from "../models/Return.js";
import { Sale } from "../models/Sale.js";
import { Shop } from "../models/Shop.js";
import { User } from "../models/User.js";
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from "./testDb.js";

const TEST_SETUP_KEY = "super-secret-setup-key";
const TEST_JWT_SECRET = "test-jwt-secret-key-for-analytics-tests";

describe("Analytics module & routes", () => {
  const app = createApp({
    clientUrl: "http://localhost:5173",
    jwtSecret: TEST_JWT_SECRET,
    setupKey: TEST_SETUP_KEY,
    lowStockDaysThreshold: 7,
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

  it("computes top sellers, profit summary, return rate (including 0-sales null case), and demand trend", async () => {
    const now = new Date("2026-12-18T12:00:00.000Z");
    const twoDaysAgo = new Date("2026-12-16T10:00:00.000Z");
    const fortyDaysAgo = new Date("2026-11-08T10:00:00.000Z");

    const [chips, milk, oldItem] = await Promise.all([
      Product.create({
        name: "Lays Classic",
        size: "50g",
        aliases: ["lays", "chips"],
        costPrice: 40,
        salePrice: 50,
        stockQty: 50,
        reorderLevel: 10,
      }),
      Product.create({
        name: "Olpers Milk",
        size: "1L",
        aliases: ["doodh"],
        costPrice: 260,
        salePrice: 295,
        stockQty: 5,
        reorderLevel: 10,
      }),
      Product.create({
        name: "Old Biscuits",
        size: "Half Roll",
        costPrice: 70,
        salePrice: 90,
        stockQty: 12,
        reorderLevel: 4,
      }),
    ]);

    // Recent sales (inside 7d)
    const recentSale1 = await Sale.create({
      items: [
        {
          product: chips._id,
          name: "Lays Classic (50g)",
          qty: 10,
          unitPrice: 50,
          unitCost: 40,
        },
        {
          product: milk._id,
          name: "Olpers Milk (1L)",
          qty: 4,
          unitPrice: 295,
          unitCost: 260,
        },
      ],
      totalAmount: 10 * 50 + 4 * 295,
      totalCost: 10 * 40 + 4 * 260,
      createdAt: twoDaysAgo,
    });

    await Sale.create({
      items: [
        {
          product: chips._id,
          name: "Lays Classic (50g)",
          qty: 4,
          unitPrice: 50,
          unitCost: 40,
        },
      ],
      totalAmount: 200,
      totalCost: 160,
      createdAt: now,
    });

    // Old sale (outside 7d, inside 90d)
    const oldSale = await Sale.create({
      items: [
        {
          product: oldItem._id,
          name: "Old Biscuits (Half Roll)",
          qty: 5,
          unitPrice: 90,
          unitCost: 70,
        },
      ],
      totalAmount: 450,
      totalCost: 350,
      createdAt: fortyDaysAgo,
    });

    // Returns inside 7d: 1 milk returned (damaged), 1 oldItem returned (0 sales in 7d)
    await Return.create([
      {
        sale: recentSale1._id,
        product: milk._id,
        productName: "Olpers Milk (1L)",
        qty: 1,
        reason: "Damaged box",
        restocked: false,
        createdAt: twoDaysAgo,
      },
      {
        sale: oldSale._id,
        product: oldItem._id,
        productName: "Old Biscuits (Half Roll)",
        qty: 2,
        reason: "Customer changed mind",
        restocked: true,
        createdAt: twoDaysAgo,
      },
    ]);

    const range7d = resolvePeriodRange("7d", now);
    const topSellers = await getTopSellers(range7d, 5);
    expect(topSellers).toHaveLength(2);
    expect(topSellers[0]).toMatchObject({
      productId: chips._id.toString(),
      soldQty: 14,
      revenue: 700,
      profit: 140,
    });

    const profit7d = await getProfitSummary(range7d);
    expect(profit7d).toEqual({
      revenue: 10 * 50 + 4 * 295 + 4 * 50,
      cost: 10 * 40 + 4 * 260 + 4 * 40,
      profit: 14 * 10 + 4 * 35,
      saleCount: 2,
      unitsSold: 18,
    });

    const mostReturned = await getMostReturned(range7d, 5);
    expect(mostReturned).toHaveLength(2);
    const oldItemReturn = mostReturned.find(
      (item) => item.productId === oldItem._id.toString()
    );
    const milkReturn = mostReturned.find(
      (item) => item.productId === milk._id.toString()
    );
    expect(oldItemReturn?.returnRate).toBeNull();
    expect(milkReturn).toMatchObject({
      returnedQty: 1,
      damagedQty: 1,
      soldQty: 4,
      returnRate: 0.25,
    });

    const trend = await getDemandTrend("lays", range7d, "day");
    expect(trend.product?.name).toBe("Lays Classic");
    expect(trend.points).toEqual([
      { period: "2026-12-16", soldQty: 10, revenue: 500 },
      { period: "2026-12-18", soldQty: 4, revenue: 200 },
    ]);
  });

  it("computes low stock, stock-out forecast, and reorder suggestions accurately", async () => {
    const now = new Date("2026-12-18T12:00:00.000Z");
    const fiveDaysAgo = new Date("2026-12-13T12:00:00.000Z");

    const [fastProduct, slowProduct, idleProduct, archivedProduct] =
      await Promise.all([
        Product.create({
          name: "Tapal Tea",
          size: "900g",
          costPrice: 1200,
          salePrice: 1400,
          stockQty: 10,
          reorderLevel: 12,
        }),
        Product.create({
          name: "Dalda Oil",
          size: "1L",
          costPrice: 490,
          salePrice: 540,
          stockQty: 30,
          reorderLevel: 5,
        }),
        Product.create({
          name: "Jam",
          size: "440g",
          costPrice: 350,
          salePrice: 420,
          stockQty: 4,
          reorderLevel: 5,
        }),
        Product.create({
          name: "Archived Soap",
          costPrice: 100,
          salePrice: 120,
          stockQty: 0,
          reorderLevel: 5,
          isActive: false,
        }),
      ]);

    // 28 units in 14d -> avgDailySales = 2/day -> stock 10 => 5.0 days left (about to run out)
    // 14 units in 14d -> avgDailySales = 1/day -> stock 30 => 30.0 days left (ok)
    await Sale.create({
      items: [
        {
          product: fastProduct._id,
          name: "Tapal Tea (900g)",
          qty: 28,
          unitPrice: 1400,
          unitCost: 1200,
        },
        {
          product: slowProduct._id,
          name: "Dalda Oil (1L)",
          qty: 14,
          unitPrice: 540,
          unitCost: 490,
        },
      ],
      totalAmount: 28 * 1400 + 14 * 540,
      totalCost: 28 * 1200 + 14 * 490,
      createdAt: fiveDaysAgo,
    });

    const lowStock = await getLowStockProducts();
    const lowStockIds = lowStock.map((item) => item.productId);
    expect(lowStockIds).toContain(fastProduct._id.toString());
    expect(lowStockIds).toContain(idleProduct._id.toString());
    expect(lowStockIds).not.toContain(archivedProduct._id.toString());

    const forecast = await getStockoutForecast({
      lookbackDays: 14,
      alertDaysThreshold: 7,
      now,
    });
    const fastForecast = forecast.find(
      (item) => item.productId === fastProduct._id.toString()
    );
    const slowForecast = forecast.find(
      (item) => item.productId === slowProduct._id.toString()
    );
    const idleForecast = forecast.find(
      (item) => item.productId === idleProduct._id.toString()
    );

    expect(fastForecast).toMatchObject({
      avgDailySales: 2,
      daysLeft: 5,
      aboutToRunOut: true,
      status: "about_to_run_out",
    });
    expect(slowForecast).toMatchObject({
      avgDailySales: 1,
      daysLeft: 30,
      aboutToRunOut: false,
      status: "ok",
    });
    expect(idleForecast).toMatchObject({
      avgDailySales: 0,
      daysLeft: null,
      aboutToRunOut: false,
      status: "no_recent_sales",
    });

    const reorder = await getReorderSuggestions({
      lookbackDays: 14,
      coverDays: 14,
      now,
    });
    // fastProduct: 2 * 14 - 10 = 18; slowProduct: 1 * 14 - 30 <= 0 (excluded)
    expect(reorder).toEqual([
      {
        productId: fastProduct._id.toString(),
        name: "Tapal Tea",
        size: "900g",
        stockQty: 10,
        avgDailySales: 2,
        suggestedQty: 18,
        estimatedCost: 18 * 1200,
      },
    ]);
  });

  it("protects /api/analytics/* with auth and returns expected payloads when authenticated", async () => {
    const unauth = await request(app).get("/api/analytics/summary");
    expect(unauth.status).toBe(401);

    const agent = request.agent(app);
    await agent.post("/api/auth/setup").send({
      setupKey: TEST_SETUP_KEY,
      email: "owner@example.com",
      password: "password123",
      shopName: "Madina Mart",
      phone: "0300-1234567",
    });

    const prodRes = await agent.post("/api/products").send({
      name: "Soya Sauce",
      size: "300ml",
      costPrice: 150,
      salePrice: 200,
      stockQty: 10,
      reorderLevel: 8,
    });
    const productId = prodRes.body.product._id as string;

    await agent.post("/api/sales").send({
      items: [{ productId, qty: 3 }],
    });

    const [summaryRes, topRes, returnsRes, lowRes, forecastRes, profitRes] =
      await Promise.all([
        agent.get("/api/analytics/summary"),
        agent.get("/api/analytics/top-sellers?period=7d"),
        agent.get("/api/analytics/most-returned?period=7d"),
        agent.get("/api/analytics/low-stock"),
        agent.get("/api/analytics/stockout-forecast"),
        agent.get("/api/analytics/profit?period=today"),
      ]);

    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.today).toMatchObject({
      revenue: 600,
      cost: 450,
      profit: 150,
      saleCount: 1,
      unitsSold: 3,
    });
    expect(summaryRes.body.lowStockCount).toBe(1);

    expect(topRes.status).toBe(200);
    expect(topRes.body.items).toHaveLength(1);
    expect(returnsRes.status).toBe(200);
    expect(lowRes.status).toBe(200);
    expect(lowRes.body.items).toHaveLength(1);
    expect(forecastRes.status).toBe(200);
    expect(profitRes.status).toBe(200);
    expect(profitRes.body.profit).toBe(150);
  });
});
