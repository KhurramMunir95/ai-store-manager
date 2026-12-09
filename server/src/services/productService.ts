/**
 * Business logic for Product CRUD, search across name/aliases/sku/category, and soft deletion.
 * Initial stock is routed through stockService so StockMovement stays consistent.
 */
import { Types } from "mongoose";
import { AppError } from "../middleware/errorHandler.js";
import { Product, type ProductDocument } from "../models/Product.js";
import { recordInitialStock } from "./stockService.js";

export interface CreateProductInput {
  name: string;
  size?: string;
  category?: string;
  aliases?: string[];
  sku?: string;
  costPrice: number;
  salePrice: number;
  stockQty?: number;
  reorderLevel?: number;
}

export interface UpdateProductInput {
  name?: string;
  size?: string;
  category?: string;
  aliases?: string[];
  sku?: string;
  costPrice?: number;
  salePrice?: number;
  reorderLevel?: number;
  isActive?: boolean;
}

export interface ListProductsQuery {
  q?: string;
  includeInactive?: boolean;
}

function normalizeAliases(aliases: string[] | undefined): string[] {
  if (!aliases) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of aliases) {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (trimmed.length > 0 && !seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: unknown }).code === 11000
  );
}

export async function createProduct(
  input: CreateProductInput
): Promise<ProductDocument> {
  const initialStockQty = input.stockQty ?? 0;
  const trimmedSku = input.sku?.trim();

  let created: ProductDocument;
  try {
    created = await Product.create({
      name: input.name.trim(),
      size: input.size?.trim() ?? "",
      category: input.category?.trim() ?? "",
      aliases: normalizeAliases(input.aliases),
      ...(trimmedSku ? { sku: trimmedSku } : {}),
      costPrice: input.costPrice,
      salePrice: input.salePrice,
      stockQty: 0,
      reorderLevel: input.reorderLevel ?? 0,
      isActive: true,
    });
  } catch (err: unknown) {
    if (isDuplicateKeyError(err)) {
      throw new AppError(409, "DUPLICATE_SKU", "A product with this SKU already exists");
    }
    throw err;
  }

  if (initialStockQty > 0) {
    try {
      const updated = await recordInitialStock(created._id, initialStockQty);
      if (updated) {
        return updated;
      }
    } catch (err: unknown) {
      await Product.deleteOne({ _id: created._id });
      throw err;
    }
  }

  return created;
}

export async function listProducts(
  query: ListProductsQuery = {}
): Promise<ProductDocument[]> {
  const filter: Record<string, unknown> = {};

  if (!query.includeInactive) {
    filter.isActive = true;
  }

  const searchTerm = query.q?.trim();
  if (searchTerm && searchTerm.length > 0) {
    const regex = new RegExp(escapeRegex(searchTerm), "i");
    filter.$or = [
      { name: regex },
      { aliases: regex },
      { sku: regex },
      { category: regex },
      { size: regex },
    ];
  }

  return Product.find(filter).sort({ name: 1, createdAt: -1 });
}

export async function getProductById(id: string): Promise<ProductDocument> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, "INVALID_ID", "Invalid product id");
  }

  const product = await Product.findById(id);
  if (!product) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }

  return product;
}

export async function updateProduct(
  id: string,
  input: UpdateProductInput
): Promise<ProductDocument> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, "INVALID_ID", "Invalid product id");
  }

  const setFields: Record<string, unknown> = {};
  const unsetFields: Record<string, 1> = {};

  if (input.name !== undefined) setFields.name = input.name.trim();
  if (input.size !== undefined) setFields.size = input.size.trim();
  if (input.category !== undefined) setFields.category = input.category.trim();
  if (input.aliases !== undefined) {
    setFields.aliases = normalizeAliases(input.aliases);
  }
  if (input.sku !== undefined) {
    const trimmedSku = input.sku.trim();
    if (trimmedSku.length > 0) {
      setFields.sku = trimmedSku;
    } else {
      unsetFields.sku = 1;
    }
  }
  if (input.costPrice !== undefined) setFields.costPrice = input.costPrice;
  if (input.salePrice !== undefined) setFields.salePrice = input.salePrice;
  if (input.reorderLevel !== undefined) {
    setFields.reorderLevel = input.reorderLevel;
  }
  if (input.isActive !== undefined) setFields.isActive = input.isActive;

  const updateOperation: Record<string, unknown> = {};
  if (Object.keys(setFields).length > 0) {
    updateOperation.$set = setFields;
  }
  if (Object.keys(unsetFields).length > 0) {
    updateOperation.$unset = unsetFields;
  }

  try {
    const updated = await Product.findByIdAndUpdate(id, updateOperation, {
      new: true,
      runValidators: true,
    });
    if (!updated) {
      throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
    }
    return updated;
  } catch (err: unknown) {
    if (isDuplicateKeyError(err)) {
      throw new AppError(409, "DUPLICATE_SKU", "A product with this SKU already exists");
    }
    throw err;
  }
}

export async function softDeleteProduct(id: string): Promise<ProductDocument> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, "INVALID_ID", "Invalid product id");
  }

  const updated = await Product.findByIdAndUpdate(
    id,
    { $set: { isActive: false } },
    { new: true }
  );

  if (!updated) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }

  return updated;
}
