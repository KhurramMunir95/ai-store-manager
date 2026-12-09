/**
 * Thin Express routes for owner Sales (/api/sales/*).
 */
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/errorHandler.js";
import { createSale, getSaleById, listSales } from "../services/saleService.js";

const createSaleSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1, "productId is required"),
        qty: z.number().int("qty must be a whole number").min(1),
      })
    )
    .min(1, "Sale must include at least one item"),
});

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export function createSalesRouter(): Router {
  const router = Router();

  router.get(
    "/",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { limit } = listQuerySchema.parse(req.query);
        const sales = await listSales(limit);
        res.status(200).json({ sales });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.get(
    "/:id",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = req.params.id;
        if (typeof id !== "string" || id.length === 0) {
          throw new AppError(400, "INVALID_ID", "Sale id is required");
        }
        const result = await getSaleById(id);
        res.status(200).json(result);
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.post(
    "/",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const input = createSaleSchema.parse(req.body);
        const sale = await createSale(input.items);
        res.status(201).json({ sale });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  return router;
}
