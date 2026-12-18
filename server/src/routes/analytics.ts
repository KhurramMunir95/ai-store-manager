/**
 * Thin Express routes for owner Dashboard analytics (/api/analytics/*).
 * Validates query params with Zod and delegates calculations to analytics/*.
 */
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  ANALYTICS_PERIODS,
  getDashboardSummary,
  getLowStockProducts,
  getMostReturned,
  getProfitSummary,
  getStockoutForecast,
  getTopSellers,
  resolvePeriodRange,
} from "../analytics/index.js";

export interface AnalyticsRouterOptions {
  lowStockDaysThreshold: number;
}

const periodQuerySchema = z.object({
  period: z.enum(ANALYTICS_PERIODS).default("30d"),
});

const rankedListQuerySchema = z.object({
  period: z.enum(ANALYTICS_PERIODS).default("30d"),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export function createAnalyticsRouter(
  options: AnalyticsRouterOptions
): Router {
  const router = Router();

  router.get(
    "/summary",
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const summary = await getDashboardSummary({
          lowStockDaysThreshold: options.lowStockDaysThreshold,
        });
        res.status(200).json(summary);
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.get(
    "/top-sellers",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { period, limit } = rankedListQuerySchema.parse(req.query);
        const range = resolvePeriodRange(period);
        const items = await getTopSellers(range, limit);
        res.status(200).json({ period, items });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.get(
    "/most-returned",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { period, limit } = rankedListQuerySchema.parse(req.query);
        const range = resolvePeriodRange(period);
        const items = await getMostReturned(range, limit);
        res.status(200).json({ period, items });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.get(
    "/low-stock",
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const items = await getLowStockProducts();
        res.status(200).json({ items });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.get(
    "/stockout-forecast",
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const items = await getStockoutForecast({
          alertDaysThreshold: options.lowStockDaysThreshold,
        });
        res.status(200).json({
          thresholdDays: options.lowStockDaysThreshold,
          items,
        });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.get(
    "/profit",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { period } = periodQuerySchema.parse(req.query);
        const range = resolvePeriodRange(period);
        const summary = await getProfitSummary(range);
        res.status(200).json({ period, ...summary });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  return router;
}
