/**
 * Business logic for creating and listing Returns.
 * Prevents over-returning beyond sold qty and skips restocking when items are damaged.
 */
import { Types } from "mongoose";
import { AppError } from "../middleware/errorHandler.js";
import { Return, type ReturnDocument } from "../models/Return.js";
import { Sale } from "../models/Sale.js";
import {
  restockFromReturn,
  rollbackAppliedStockMovements,
  type AppliedStockMovement,
} from "./stockService.js";

export interface CreateReturnInput {
  saleId: string;
  productId: string;
  qty: number;
  reason: string;
  damaged?: boolean;
}

const DAMAGED_REASON_PATTERN =
  /\b(damag\w*|broken|expired|kharab|toot\w*|phat\w*|leak\w*|spoil\w*)\b/i;

export function isDamagedReturn(reason: string, damaged?: boolean): boolean {
  if (damaged !== undefined) {
    return damaged;
  }
  return DAMAGED_REASON_PATTERN.test(reason);
}

export async function createReturn(
  input: CreateReturnInput
): Promise<ReturnDocument> {
  if (!Types.ObjectId.isValid(input.saleId)) {
    throw new AppError(400, "INVALID_ID", "Invalid sale id");
  }
  if (!Types.ObjectId.isValid(input.productId)) {
    throw new AppError(400, "INVALID_ID", "Invalid product id");
  }
  if (!Number.isInteger(input.qty) || input.qty < 1) {
    throw new AppError(400, "INVALID_QTY", "Return quantity must be at least 1");
  }

  const trimmedReason = input.reason.trim();
  if (trimmedReason.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "Return reason is required");
  }

  const sale = await Sale.findById(input.saleId);
  if (!sale) {
    throw new AppError(404, "SALE_NOT_FOUND", "Sale not found");
  }

  const saleItem = sale.items.find(
    (item) => item.product.toString() === input.productId
  );
  if (!saleItem) {
    throw new AppError(
      400,
      "PRODUCT_NOT_IN_SALE",
      "This product was not part of the selected sale"
    );
  }

  const priorReturns = await Return.find({
    sale: sale._id,
    product: saleItem.product,
  });
  const alreadyReturned = priorReturns.reduce((sum, ret) => sum + ret.qty, 0);

  if (alreadyReturned + input.qty > saleItem.qty) {
    const remaining = Math.max(0, saleItem.qty - alreadyReturned);
    throw new AppError(
      400,
      "RETURN_QTY_EXCEEDED",
      `Cannot return ${input.qty}; only ${remaining} remaining returnable from this sale`
    );
  }

  const shouldRestock = !isDamagedReturn(trimmedReason, input.damaged);
  let appliedMovement: AppliedStockMovement | null = null;

  if (shouldRestock) {
    appliedMovement = await restockFromReturn(
      saleItem.product,
      input.qty,
      `return: ${trimmedReason}`
    );
  }

  try {
    return await Return.create({
      sale: sale._id,
      product: saleItem.product,
      productName: saleItem.name,
      qty: input.qty,
      reason: trimmedReason,
      restocked: shouldRestock,
    });
  } catch (err: unknown) {
    if (appliedMovement) {
      await rollbackAppliedStockMovements([appliedMovement]);
    }
    throw err;
  }
}

export async function listReturns(limit = 50): Promise<ReturnDocument[]> {
  return Return.find().sort({ createdAt: -1 }).limit(limit);
}
