/**
 * Single source of truth for modifying Product.stockQty.
 * Every stock mutation writes an accompanying StockMovement audit entry and supports rollback.
 */
import { Types } from "mongoose";
import { AppError } from "../middleware/errorHandler.js";
import { Product, type ProductDocument } from "../models/Product.js";
import {
  StockMovement,
  type StockMovementDocument,
  type StockMovementType,
} from "../models/StockMovement.js";

export interface ApplyStockMovementInput {
  productId: string | Types.ObjectId;
  type: StockMovementType;
  qtyChange: number;
  note?: string;
  isDemo?: boolean;
}

export interface AppliedStockMovement {
  product: ProductDocument;
  movement: StockMovementDocument;
  qtyChange: number;
}

export async function applyStockMovementWithRecord(
  input: ApplyStockMovementInput
): Promise<AppliedStockMovement> {
  const { productId, type, qtyChange, note, isDemo } = input;

  if (!Number.isInteger(qtyChange) || qtyChange === 0) {
    throw new AppError(
      400,
      "INVALID_STOCK_CHANGE",
      "Stock quantity change must be a non-zero integer"
    );
  }

  const filter =
    qtyChange < 0
      ? { _id: productId, stockQty: { $gte: Math.abs(qtyChange) } }
      : { _id: productId };

  const updatedProduct = await Product.findOneAndUpdate(
    filter,
    { $inc: { stockQty: qtyChange } },
    { new: true }
  );

  if (!updatedProduct) {
    const exists = await Product.exists({ _id: productId });
    if (!exists) {
      throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
    }
    throw new AppError(
      400,
      "INSUFFICIENT_STOCK",
      "Insufficient stock for this operation"
    );
  }

  try {
    const movement = await StockMovement.create({
      product: updatedProduct._id,
      type,
      qtyChange,
      note: note?.trim() ?? "",
      isDemo: isDemo ?? false,
    });
    return { product: updatedProduct, movement, qtyChange };
  } catch (err: unknown) {
    // Roll back stockQty if the audit movement could not be recorded.
    await Product.updateOne(
      { _id: updatedProduct._id },
      { $inc: { stockQty: -qtyChange } }
    );
    throw err;
  }
}

export async function applyStockMovement(
  input: ApplyStockMovementInput
): Promise<ProductDocument> {
  const result = await applyStockMovementWithRecord(input);
  return result.product;
}

export async function rollbackAppliedStockMovements(
  applied: AppliedStockMovement[]
): Promise<void> {
  for (const entry of [...applied].reverse()) {
    await Product.updateOne(
      { _id: entry.product._id },
      { $inc: { stockQty: -entry.qtyChange } }
    );
    await StockMovement.deleteOne({ _id: entry.movement._id });
  }
}

export async function recordInitialStock(
  productId: string | Types.ObjectId,
  initialStockQty: number
): Promise<ProductDocument | null> {
  if (initialStockQty === 0) {
    return null;
  }
  return applyStockMovement({
    productId,
    type: "restock",
    qtyChange: initialStockQty,
    note: "initial stock",
  });
}

export async function restockProduct(
  productId: string,
  qty: number,
  note?: string
): Promise<ProductDocument> {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError(400, "INVALID_ID", "Invalid product id");
  }
  if (!Number.isInteger(qty) || qty < 1) {
    throw new AppError(
      400,
      "INVALID_QTY",
      "Restock quantity must be a positive integer"
    );
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }
  if (!product.isActive) {
    throw new AppError(
      400,
      "PRODUCT_INACTIVE",
      "Cannot restock an archived product"
    );
  }

  return applyStockMovement({
    productId: product._id,
    type: "restock",
    qtyChange: qty,
    note: note?.trim() || "manual restock",
  });
}

export async function deductStockForSaleItems(
  items: Array<{ productId: Types.ObjectId; qty: number }>,
  note: string
): Promise<AppliedStockMovement[]> {
  const applied: AppliedStockMovement[] = [];
  try {
    for (const item of items) {
      const record = await applyStockMovementWithRecord({
        productId: item.productId,
        type: "sale",
        qtyChange: -item.qty,
        note,
      });
      applied.push(record);
    }
    return applied;
  } catch (err: unknown) {
    await rollbackAppliedStockMovements(applied);
    throw err;
  }
}

export async function restockFromReturn(
  productId: Types.ObjectId,
  qty: number,
  note: string
): Promise<AppliedStockMovement> {
  return applyStockMovementWithRecord({
    productId,
    type: "return",
    qtyChange: qty,
    note,
  });
}
