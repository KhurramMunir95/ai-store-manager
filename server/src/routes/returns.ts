/**
 * Thin Express routes for owner Returns (/api/returns/*).
 */
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { createReturn, listReturns } from "../services/returnService.js";

const createReturnSchema = z.object({
  saleId: z.string().trim().min(1, "saleId is required"),
  productId: z.string().trim().min(1, "productId is required"),
  qty: z.number().int("qty must be a whole number").min(1),
  reason: z.string().trim().min(1, "Return reason is required"),
  damaged: z.boolean().optional(),
});

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export function createReturnsRouter(): Router {
  const router = Router();

  router.get(
    "/",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { limit } = listQuerySchema.parse(req.query);
        const returns = await listReturns(limit);
        res.status(200).json({ returns });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.post(
    "/",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const input = createReturnSchema.parse(req.body);
        const ret = await createReturn(input);
        res.status(201).json({ return: ret });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  return router;
}
