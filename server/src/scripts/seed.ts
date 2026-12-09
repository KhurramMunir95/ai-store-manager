/**
 * Safe demo data seeder (`npm run seed`).
 * Only deletes and recreates records tagged with isDemo: true so owner data stays untouched.
 * Validates SEED_OWNER_PASSWORD only when executed; never stores a hardcoded password.
 */
import { faker } from "@faker-js/faker";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { Product, type ProductDocument } from "../models/Product.js";
import { Return } from "../models/Return.js";
import { Sale } from "../models/Sale.js";
import { Shop } from "../models/Shop.js";
import { StockMovement } from "../models/StockMovement.js";
import { User } from "../models/User.js";
import { DEMO_PRODUCTS, type DemoProductSeed } from "./demoProducts.js";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(currentDir, "../../.env") });

const seedEnvSchema = z.object({
  MONGODB_URI: z.string().trim().min(1, "MONGODB_URI is required in server/.env"),
  SEED_OWNER_PASSWORD: z
    .string()
    .min(6, "SEED_OWNER_PASSWORD (min 6 chars) is required in server/.env"),
});

const DEMO_OWNER_EMAIL = "owner@demo.com";

export interface SeedPreview {
  willDelete: {
    demoProducts: number;
    demoSales: number;
    demoReturns: number;
    demoStockMovements: number;
    demoUsers: number;
    demoShops: number;
  };
  willKeep: {
    ownerUsers: number;
    ownerShops: number;
    ownerProducts: number;
    ownerSales: number;
    ownerReturns: number;
  };
  skippedDuplicateProducts: string[];
  willCreate: {
    demoProducts: number;
    demoSalesTarget: number;
    demoReturnsTarget: number;
  };
}

export interface SeedResult {
  deleted: SeedPreview["willDelete"];
  skippedDuplicateProducts: string[];
  created: {
    demoUserCreated: boolean;
    demoShopCreated: boolean;
    products: number;
    sales: number;
    returns: number;
    stockMovements: number;
  };
}

function productKey(name: string, size: string): string {
  return `${name.trim().toLowerCase()}::${size.trim().toLowerCase()}`;
}

function pickWeighted<T>(items: T[], weights: number[]): T {
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let threshold = faker.number.float({ min: 0, max: totalWeight });
  for (let i = 0; i < items.length; i++) {
    threshold -= weights[i] ?? 1;
    if (threshold <= 0) {
      return items[i]!;
    }
  }
  return items[items.length - 1]!;
}

export async function getSeedPreview(): Promise<SeedPreview> {
  const [
    demoProducts,
    demoSales,
    demoReturns,
    demoStockMovements,
    demoUsers,
    demoShops,
    ownerUsers,
    ownerShops,
    ownerProductDocs,
    ownerSales,
    ownerReturns,
  ] = await Promise.all([
    Product.countDocuments({ isDemo: true }),
    Sale.countDocuments({ isDemo: true }),
    Return.countDocuments({ isDemo: true }),
    StockMovement.countDocuments({ isDemo: true }),
    User.countDocuments({ email: DEMO_OWNER_EMAIL }),
    Shop.countDocuments({ isDemo: true }),
    User.countDocuments({ email: { $ne: DEMO_OWNER_EMAIL } }),
    Shop.countDocuments({ isDemo: { $ne: true } }),
    Product.find({ isDemo: { $ne: true } }).select("name size"),
    Sale.countDocuments({ isDemo: { $ne: true } }),
    Return.countDocuments({ isDemo: { $ne: true } }),
  ]);

  const existingKeys = new Set(
    ownerProductDocs.map((doc) => productKey(doc.name, doc.size ?? ""))
  );

  const skippedDuplicateProducts: string[] = [];
  let creatableProducts = 0;
  for (const item of DEMO_PRODUCTS) {
    if (existingKeys.has(productKey(item.name, item.size))) {
      skippedDuplicateProducts.push(`${item.name} (${item.size})`);
    } else {
      creatableProducts += 1;
    }
  }

  return {
    willDelete: {
      demoProducts,
      demoSales,
      demoReturns,
      demoStockMovements,
      demoUsers,
      demoShops,
    },
    willKeep: {
      ownerUsers,
      ownerShops,
      ownerProducts: ownerProductDocs.length,
      ownerSales,
      ownerReturns,
    },
    skippedDuplicateProducts,
    willCreate: {
      demoProducts: creatableProducts,
      demoSalesTarget: creatableProducts > 0 ? 800 : 0,
      demoReturnsTarget: creatableProducts > 0 ? 40 : 0,
    },
  };
}

export async function seedDemoData(
  seedOwnerPassword: string
): Promise<SeedResult> {
  faker.seed(20261209);

  // 1. Delete ONLY demo-tagged data; never touch owner records.
  const [delReturns, delSales, delMovements, delProducts, delUsers, delShops] =
    await Promise.all([
      Return.deleteMany({ isDemo: true }),
      Sale.deleteMany({ isDemo: true }),
      StockMovement.deleteMany({ isDemo: true }),
      Product.deleteMany({ isDemo: true }),
      User.deleteMany({ email: DEMO_OWNER_EMAIL }),
      Shop.deleteMany({ isDemo: true }),
    ]);

  // 2. Reuse owner's existing shop if present; otherwise create a demo shop.
  let shop = await Shop.findOne({ isDemo: { $ne: true } });
  let demoShopCreated = false;
  if (!shop) {
    shop = await Shop.create({
      name: "Madina Super Mart (Demo)",
      phone: "0300-5551234",
      address: "Main Market, Gulberg, Lahore",
      openingHours: "9:00 AM - 11:00 PM",
      publicSlug: "madina-mart-demo",
      currency: "PKR",
      isDemo: true,
    });
    demoShopCreated = true;
  }

  // 3. Ensure demo owner exists without colliding with isPrimaryOwner lock.
  const anyPrimaryOwnerExists = await User.exists({ isPrimaryOwner: true });
  const passwordHash = await bcrypt.hash(seedOwnerPassword, 10);
  await User.create({
    email: DEMO_OWNER_EMAIL,
    passwordHash,
    role: "owner",
    ...(anyPrimaryOwnerExists ? {} : { isPrimaryOwner: true }),
    shop: shop._id,
  });

  // 4. Insert ~40 demo products, skipping any that match an existing owner product by name + size.
  const ownerProducts = await Product.find({ isDemo: { $ne: true } }).select(
    "name size"
  );
  const existingKeys = new Set(
    ownerProducts.map((doc) => productKey(doc.name, doc.size ?? ""))
  );

  const skippedDuplicateProducts: string[] = [];
  const seededSpecs: Array<{
    spec: DemoProductSeed;
    doc: ProductDocument;
    soldQty: number;
    restockedReturnQty: number;
  }> = [];

  for (const spec of DEMO_PRODUCTS) {
    if (existingKeys.has(productKey(spec.name, spec.size))) {
      const label = `${spec.name} (${spec.size})`;
      skippedDuplicateProducts.push(label);
      console.log(`Skipping demo product "${label}" — already exists in your store.`);
      continue;
    }

    const doc = await Product.create({
      name: spec.name,
      size: spec.size,
      category: spec.category,
      aliases: spec.aliases,
      sku: spec.sku,
      costPrice: spec.costPrice,
      salePrice: spec.salePrice,
      stockQty: spec.targetStockQty,
      reorderLevel: spec.reorderLevel,
      isActive: true,
      isDemo: true,
    });
    seededSpecs.push({ spec, doc, soldQty: 0, restockedReturnQty: 0 });
  }

  const movementDocs: Array<{
    product: Types.ObjectId;
    type: "sale" | "return" | "restock";
    qtyChange: number;
    note: string;
    isDemo: boolean;
    createdAt: Date;
  }> = [];

  const saleDocsToInsert: Array<{
    _id: Types.ObjectId;
    items: Array<{
      product: Types.ObjectId;
      name: string;
      qty: number;
      unitPrice: number;
      unitCost: number;
    }>;
    totalAmount: number;
    totalCost: number;
    isDemo: boolean;
    createdAt: Date;
  }> = [];

  const now = Date.now();
  const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;

  if (seededSpecs.length > 0) {
    const weights = seededSpecs.map((entry) => entry.spec.salesWeight);

    // 5. Generate ~800 sales over the last 60 days.
    for (let i = 0; i < 800; i++) {
      const itemCount = faker.number.int({ min: 1, max: 4 });
      const chosenIndices = new Set<number>();
      const saleItems: Array<{
        product: Types.ObjectId;
        name: string;
        qty: number;
        unitPrice: number;
        unitCost: number;
      }> = [];

      const createdAt = new Date(
        now - faker.number.int({ min: 60_000, max: sixtyDaysMs })
      );

      let totalAmount = 0;
      let totalCost = 0;

      for (let k = 0; k < itemCount; k++) {
        const picked = pickWeighted(seededSpecs, weights);
        const idx = seededSpecs.indexOf(picked);
        if (chosenIndices.has(idx)) continue;
        chosenIndices.add(idx);

        const qty = faker.number.int({ min: 1, max: 3 });
        picked.soldQty += qty;

        saleItems.push({
          product: picked.doc._id,
          name: `${picked.doc.name} (${picked.doc.size})`,
          qty,
          unitPrice: picked.doc.salePrice,
          unitCost: picked.doc.costPrice,
        });
        totalAmount += picked.doc.salePrice * qty;
        totalCost += picked.doc.costPrice * qty;

        movementDocs.push({
          product: picked.doc._id,
          type: "sale",
          qtyChange: -qty,
          note: "demo sale",
          isDemo: true,
          createdAt,
        });
      }

      if (saleItems.length > 0) {
        saleDocsToInsert.push({
          _id: new Types.ObjectId(),
          items: saleItems,
          totalAmount,
          totalCost,
          isDemo: true,
          createdAt,
        });
      }
    }

    await Sale.insertMany(saleDocsToInsert);

    // 6. Generate ~40 returns linked to generated demo sales.
    const returnReasons = [
      { reason: "Customer changed mind", damaged: false },
      { reason: "Wrong size purchased", damaged: false },
      { reason: "Damaged packaging", damaged: true },
      { reason: "Expired or spoiled", damaged: true },
      { reason: "Seal broken / leaking", damaged: true },
    ];

    const specByProductId = new Map(
      seededSpecs.map((entry) => [entry.doc._id.toString(), entry])
    );

    const returnDocsToInsert: Array<{
      sale: Types.ObjectId;
      product: Types.ObjectId;
      productName: string;
      qty: number;
      reason: string;
      restocked: boolean;
      isDemo: boolean;
      createdAt: Date;
    }> = [];

    const usedSaleProductPairs = new Set<string>();
    let attempts = 0;
    while (returnDocsToInsert.length < 40 && attempts < 500) {
      attempts += 1;
      const sale = faker.helpers.arrayElement(saleDocsToInsert);
      const item = faker.helpers.arrayElement(sale.items);
      const pairKey = `${sale._id.toString()}::${item.product.toString()}`;
      if (usedSaleProductPairs.has(pairKey)) continue;

      const entry = specByProductId.get(item.product.toString());
      if (!entry) continue;

      // Bias toward products with higher returnWeight for realistic analytics.
      if (
        faker.number.int({ min: 1, max: 6 }) > entry.spec.returnWeight &&
        attempts < 250
      ) {
        continue;
      }

      usedSaleProductPairs.add(pairKey);
      const qty = Math.min(item.qty, faker.number.int({ min: 1, max: item.qty }));
      const pickedReason = faker.helpers.arrayElement(returnReasons);
      const restocked = !pickedReason.damaged;
      const returnDate = new Date(
        Math.min(now, sale.createdAt.getTime() + faker.number.int({ min: 3600_000, max: 172_800_000 }))
      );

      if (restocked) {
        entry.restockedReturnQty += qty;
        movementDocs.push({
          product: item.product,
          type: "return",
          qtyChange: qty,
          note: `demo return: ${pickedReason.reason}`,
          isDemo: true,
          createdAt: returnDate,
        });
      }

      returnDocsToInsert.push({
        sale: sale._id,
        product: item.product,
        productName: item.name,
        qty,
        reason: pickedReason.reason,
        restocked,
        isDemo: true,
        createdAt: returnDate,
      });
    }

    if (returnDocsToInsert.length > 0) {
      await Return.insertMany(returnDocsToInsert);
    }

    // 7. Write initial restock movements so ledger totals reconcile with targetStockQty.
    const startOfWindow = new Date(now - sixtyDaysMs - 3600_000);
    for (const entry of seededSpecs) {
      const openingQty =
        entry.doc.stockQty + entry.soldQty - entry.restockedReturnQty;
      if (openingQty > 0) {
        movementDocs.push({
          product: entry.doc._id,
          type: "restock",
          qtyChange: openingQty,
          note: "demo initial stock",
          isDemo: true,
          createdAt: startOfWindow,
        });
      }
    }

    if (movementDocs.length > 0) {
      await StockMovement.insertMany(movementDocs);
    }

    return {
      deleted: {
        demoProducts: delProducts.deletedCount,
        demoSales: delSales.deletedCount,
        demoReturns: delReturns.deletedCount,
        demoStockMovements: delMovements.deletedCount,
        demoUsers: delUsers.deletedCount,
        demoShops: delShops.deletedCount,
      },
      skippedDuplicateProducts,
      created: {
        demoUserCreated: true,
        demoShopCreated,
        products: seededSpecs.length,
        sales: saleDocsToInsert.length,
        returns: returnDocsToInsert.length,
        stockMovements: movementDocs.length,
      },
    };
  }

  return {
    deleted: {
      demoProducts: delProducts.deletedCount,
      demoSales: delSales.deletedCount,
      demoReturns: delReturns.deletedCount,
      demoStockMovements: delMovements.deletedCount,
      demoUsers: delUsers.deletedCount,
      demoShops: delShops.deletedCount,
    },
    skippedDuplicateProducts,
    created: {
      demoUserCreated: true,
      demoShopCreated,
      products: 0,
      sales: 0,
      returns: 0,
      stockMovements: 0,
    },
  };
}

async function runCli(): Promise<void> {
  const isDryRun = process.argv.includes("--dry-run");
  const parsed = seedEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    console.error(`Seed stopped — missing/invalid environment: ${details}`);
    process.exit(1);
  }

  await connectDatabase(parsed.data.MONGODB_URI);
  try {
    const preview = await getSeedPreview();
    console.log("=== Seed Preview ===");
    console.log("Will DELETE (demo only):", preview.willDelete);
    console.log("Will KEEP (your data):", preview.willKeep);
    console.log("Skipped duplicates:", preview.skippedDuplicateProducts);
    console.log("Will CREATE:", preview.willCreate);

    if (isDryRun) {
      console.log("Dry run complete — no changes written.");
      return;
    }

    const result = await seedDemoData(parsed.data.SEED_OWNER_PASSWORD);
    console.log("=== Seed Complete ===");
    console.log("Deleted:", result.deleted);
    console.log("Created:", result.created);
  } finally {
    await disconnectDatabase();
  }
}

const isDirectExecution =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  runCli().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : "Seed failed";
    console.error("Seed error:", message);
    process.exit(1);
  });
}
