/**
 * Unit/service tests for stockService (restock, atomic deduction, inactive guard).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Product } from "../models/Product.js";
import { StockMovement } from "../models/StockMovement.js";
import { createProduct, softDeleteProduct } from "../services/productService.js";
import { applyStockMovement, restockProduct } from "../services/stockService.js";
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from "./testDb.js";

describe("stockService", () => {
  beforeAll(async () => {
    await startTestDatabase();
    await Product.syncIndexes();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  it("restocks an active product and writes a StockMovement", async () => {
    const product = await createProduct({
      name: "Dalda Oil",
      costPrice: 490,
      salePrice: 540,
      stockQty: 5,
    });

    const updated = await restockProduct(product._id.toString(), 10, "van delivery");
    expect(updated.stockQty).toBe(15);

    const movements = await StockMovement.find({ product: product._id }).sort({
      createdAt: 1,
    });
    expect(movements).toHaveLength(2);
    expect(movements[1]).toMatchObject({
      type: "restock",
      qtyChange: 10,
      note: "van delivery",
    });
  });

  it("rejects restocking an archived product", async () => {
    const product = await createProduct({
      name: "Old Item",
      costPrice: 100,
      salePrice: 120,
    });
    await softDeleteProduct(product._id.toString());

    await expect(
      restockProduct(product._id.toString(), 5)
    ).rejects.toThrow(/archived/);
  });

  it("rejects deductions that would make stockQty negative", async () => {
    const product = await createProduct({
      name: "Tapal Tea",
      costPrice: 1200,
      salePrice: 1400,
      stockQty: 3,
    });

    await expect(
      applyStockMovement({
        productId: product._id,
        type: "sale",
        qtyChange: -5,
        note: "sale",
      })
    ).rejects.toThrow(/Insufficient stock/);

    const unchanged = await Product.findById(product._id);
    expect(unchanged?.stockQty).toBe(3);
  });
});
