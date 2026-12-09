/**
 * Tests for safe demo seeding: preserves owner data, skips duplicate name+size products,
 * tags all demo records with isDemo: true, and resets only demo data on re-seed.
 */
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Product } from "../models/Product.js";
import { Return } from "../models/Return.js";
import { Sale } from "../models/Sale.js";
import { Shop } from "../models/Shop.js";
import { StockMovement } from "../models/StockMovement.js";
import { User } from "../models/User.js";
import { DEMO_PRODUCTS } from "../scripts/demoProducts.js";
import { getSeedPreview, seedDemoData } from "../scripts/seed.js";
import { createProduct } from "../services/productService.js";
import { createSale } from "../services/saleService.js";
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from "./testDb.js";

describe("Demo Seed Script Safety", () => {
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

  it("contains 40 Pakistani grocery demo products with DEMO- SKUs and aliases", () => {
    expect(DEMO_PRODUCTS).toHaveLength(40);
    for (const item of DEMO_PRODUCTS) {
      expect(item.sku.startsWith("DEMO-")).toBe(true);
      expect(item.aliases.length).toBeGreaterThan(0);
    }
  });

  it("preserves owner user/shop/products/sales, skips matching name+size, and resets only demo data", async () => {
    const ownerShop = await Shop.create({
      name: "My Real Store",
      phone: "0321-9876543",
      publicSlug: "my-real-store",
      isDemo: false,
    });

    const ownerUser = await User.create({
      email: "realowner@example.com",
      passwordHash: await bcrypt.hash("ownerpass123", 10),
      role: "owner",
      isPrimaryOwner: true,
      shop: ownerShop._id,
    });

    // Owner manually created a product matching one demo product's name + size
    const ownerProduct = await createProduct({
      name: "Shangrila Soya Sauce",
      size: "300ml",
      costPrice: 160,
      salePrice: 200,
      stockQty: 12,
    });

    const ownerSale = await createSale([
      { productId: ownerProduct._id.toString(), qty: 2 },
    ]);

    const preview = await getSeedPreview();
    expect(preview.willKeep.ownerUsers).toBe(1);
    expect(preview.willKeep.ownerProducts).toBe(1);
    expect(preview.willKeep.ownerSales).toBe(1);
    expect(preview.skippedDuplicateProducts).toContain(
      "Shangrila Soya Sauce (300ml)"
    );
    expect(preview.willCreate.demoProducts).toBe(39);

    const firstRun = await seedDemoData("demo-pass-123");
    expect(firstRun.created.products).toBe(39);
    expect(firstRun.skippedDuplicateProducts).toContain(
      "Shangrila Soya Sauce (300ml)"
    );
    expect(firstRun.created.sales).toBe(800);
    expect(firstRun.created.returns).toBe(40);

    // Owner records remain untouched
    expect(await User.findById(ownerUser._id)).not.toBeNull();
    expect(await Shop.findById(ownerShop._id)).not.toBeNull();
    const keptOwnerProduct = await Product.findById(ownerProduct._id);
    expect(keptOwnerProduct?.stockQty).toBe(10);
    expect(keptOwnerProduct?.isDemo).toBe(false);
    expect(await Sale.findById(ownerSale._id)).not.toBeNull();

    // Re-seeding deletes only demo data and keeps owner data intact
    const secondRun = await seedDemoData("demo-pass-123");
    expect(secondRun.deleted.demoProducts).toBe(39);
    expect(secondRun.deleted.demoSales).toBe(800);
    expect(secondRun.deleted.demoReturns).toBe(40);
    expect(await User.countDocuments()).toBe(2); // real owner + owner@demo.com
    expect(await Product.countDocuments({ isDemo: false })).toBe(1);
    expect(await Sale.countDocuments({ isDemo: false })).toBe(1);
    expect(await Return.countDocuments({ isDemo: true })).toBe(40);
    expect(await StockMovement.countDocuments({ isDemo: false })).toBe(2);
  });
});
