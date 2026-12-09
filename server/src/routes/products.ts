/**
 * Thin Express routes for owner Product CRUD (/api/products/*).
 * Enforces Zod validation and prevents direct stockQty edits on PATCH/PUT.
 */
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/errorHandler.js";
import {
  createProduct,
  getProductById,
  listProducts,
  softDeleteProduct,
  updateProduct,
} from "../services/productService.js";
import { restockProduct } from "../services/stockService.js";

const rupeeInt = z
  .number()
  .int("Amount must be a whole rupee integer")
  .min(0, "Amount cannot be negative");

const createProductSchema = z.object({
  name: z.string().trim().min(1, "Product name is required"),
  size: z.string().trim().optional(),
  category: z.string().trim().optional(),
  aliases: z.array(z.string().trim()).optional(),
  sku: z.string().trim().optional(),
  costPrice: rupeeInt,
  salePrice: rupeeInt,
  stockQty: z.number().int("stockQty must be an integer").min(0).optional(),
  reorderLevel: z
    .number()
    .int("reorderLevel must be an integer")
    .min(0)
    .optional(),
});

// stockQty is intentionally omitted and rejected by .strict() on product edits.
const updateProductSchema = z
  .object({
    name: z.string().trim().min(1, "Product name cannot be empty").optional(),
    size: z.string().trim().optional(),
    category: z.string().trim().optional(),
    aliases: z.array(z.string().trim()).optional(),
    sku: z.string().trim().optional(),
    costPrice: rupeeInt.optional(),
    salePrice: rupeeInt.optional(),
    reorderLevel: z
      .number()
      .int("reorderLevel must be an integer")
      .min(0)
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const listQuerySchema = z.object({
  q: z.string().optional(),
  includeInactive: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

const restockSchema = z.object({
  qty: z.number().int("Restock quantity must be a whole number").min(1),
  note: z.string().trim().optional(),
});

function getParamId(req: Request): string {
  const id = req.params.id;
  if (typeof id !== "string" || id.length === 0) {
    throw new AppError(400, "INVALID_ID", "Product id is required");
  }
  return id;
}

export function createProductsRouter(): Router {
  const router = Router();

  router.get(
    "/",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = listQuerySchema.parse(req.query);
        const products = await listProducts(query);
        res.status(200).json({ products });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.get(
    "/:id",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const product = await getProductById(getParamId(req));
        res.status(200).json({ product });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.post(
    "/",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const input = createProductSchema.parse(req.body);
        const product = await createProduct(input);
        res.status(201).json({ product });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  const handleUpdate = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const input = updateProductSchema.parse(req.body);
      const product = await updateProduct(getParamId(req), input);
      res.status(200).json({ product });
    } catch (err: unknown) {
      next(err);
    }
  };

  router.patch("/:id", handleUpdate);
  router.put("/:id", handleUpdate);

  router.delete(
    "/:id",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const product = await softDeleteProduct(getParamId(req));
        res.status(200).json({ product });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.post(
    "/:id/restock",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const input = restockSchema.parse(req.body);
        const product = await restockProduct(
          getParamId(req),
          input.qty,
          input.note
        );
        res.status(200).json({ product });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  return router;
}
