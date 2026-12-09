/**
 * Business logic for creating and querying Sales.
 * Captures unitPrice and unitCost at sale time and deducts stock atomically via stockService.
 */
import { Types } from "mongoose";
import { AppError } from "../middleware/errorHandler.js";
import { Product } from "../models/Product.js";
import { Return } from "../models/Return.js";
import { Sale, type SaleDocument } from "../models/Sale.js";
import {
  deductStockForSaleItems,
  rollbackAppliedStockMovements,
} from "./stockService.js";

export interface SaleItemInput {
  productId: string;
  qty: number;
}

export interface SaleDetailResult {
  sale: SaleDocument;
  returnedQtyByProduct: Record<string, number>;
}

function consolidateItems(
  rawItems: SaleItemInput[]
): Array<{ productId: string; qty: number }> {
  const merged = new Map<string, number>();
  for (const item of rawItems) {
    if (!Types.ObjectId.isValid(item.productId)) {
      throw new AppError(400, "INVALID_ID", `Invalid product id: ${item.productId}`);
    }
    if (!Number.isInteger(item.qty) || item.qty < 1) {
      throw new AppError(400, "INVALID_QTY", "Quantity must be at least 1");
    }
    merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.qty);
  }
  return Array.from(merged.entries()).map(([productId, qty]) => ({
    productId,
    qty,
  }));
}

export async function createSale(
  rawItems: SaleItemInput[]
): Promise<SaleDocument> {
  if (rawItems.length === 0) {
    throw new AppError(400, "EMPTY_SALE", "Sale must include at least one item");
  }

  const items = consolidateItems(rawItems);
  const productIds = items.map((item) => new Types.ObjectId(item.productId));
  const products = await Product.find({ _id: { $in: productIds } });
  const productMap = new Map(
    products.map((product) => [product._id.toString(), product])
  );

  const saleItems: Array<{
    product: Types.ObjectId;
    name: string;
    qty: number;
    unitPrice: number;
    unitCost: number;
  }> = [];

  let totalAmount = 0;
  let totalCost = 0;

  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
    }
    if (!product.isActive) {
      throw new AppError(
        400,
        "PRODUCT_INACTIVE",
        `Product "${product.name}" is archived and cannot be sold`
      );
    }
    if (product.stockQty < item.qty) {
      throw new AppError(
        400,
        "INSUFFICIENT_STOCK",
        `Insufficient stock for "${product.name}" (available: ${product.stockQty})`
      );
    }

    saleItems.push({
      product: product._id,
      name: product.size ? `${product.name} (${product.size})` : product.name,
      qty: item.qty,
      unitPrice: product.salePrice,
      unitCost: product.costPrice,
    });

    totalAmount += product.salePrice * item.qty;
    totalCost += product.costPrice * item.qty;
  }

  const appliedMovements = await deductStockForSaleItems(
    saleItems.map((item) => ({ productId: item.product, qty: item.qty })),
    "sale"
  );

  try {
    return await Sale.create({
      items: saleItems,
      totalAmount,
      totalCost,
    });
  } catch (err: unknown) {
    await rollbackAppliedStockMovements(appliedMovements);
    throw err;
  }
}

export async function listSales(limit = 50): Promise<SaleDocument[]> {
  return Sale.find().sort({ createdAt: -1 }).limit(limit);
}

export async function getSaleById(id: string): Promise<SaleDetailResult> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, "INVALID_ID", "Invalid sale id");
  }

  const sale = await Sale.findById(id);
  if (!sale) {
    throw new AppError(404, "SALE_NOT_FOUND", "Sale not found");
  }

  const existingReturns = await Return.find({ sale: sale._id });
  const returnedQtyByProduct: Record<string, number> = {};
  for (const ret of existingReturns) {
    const key = ret.product.toString();
    returnedQtyByProduct[key] = (returnedQtyByProduct[key] ?? 0) + ret.qty;
  }

  return { sale, returnedQtyByProduct };
}
