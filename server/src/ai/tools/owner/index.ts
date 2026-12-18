/**
 * Owner-only AI tools wired strictly to existing services and analytics functions.
 * Never performs raw Mongoose queries directly inside tool handlers.
 */
import { z } from "zod";
import {
  ANALYTICS_PERIODS,
  getDemandTrend,
  getLowStockProducts,
  getMostReturned,
  getProfitSummary,
  getReorderSuggestions,
  getStockoutForecast,
  getTopSellers,
  resolvePeriodRange,
} from "../../../analytics/index.js";
import { listProducts } from "../../../services/productService.js";
import { defineTool, type RegisteredTool } from "../../chatLoop.js";

export interface OwnerToolsConfig {
  lowStockDaysThreshold: number;
  reorderCoverDays: number;
}

const periodSchema = z.enum(ANALYTICS_PERIODS);

export function createOwnerTools(config: OwnerToolsConfig): RegisteredTool[] {
  const getStockTool = defineTool({
    name: "getStock",
    description:
      "Look up current stock quantity, reorder level, cost price, and sale price for products matching a name or alias.",
    parameters: {
      type: "object",
      properties: {
        productName: {
          type: "string",
          description: "Product name, brand, or alias (e.g. 'Lays', 'soya sauce', 'tapal').",
        },
      },
      required: ["productName"],
    },
    schema: z.object({
      productName: z.string().trim().min(1),
    }),
    execute: async ({ productName }) => {
      let matches = await listProducts({ q: productName });
      if (matches.length === 0) {
        const tokens = productName.split(/\s+/).filter((t) => t.length >= 2);
        for (const token of tokens) {
          matches = await listProducts({ q: token });
          if (matches.length > 0) break;
        }
      }

      return {
        query: productName,
        matches: matches.slice(0, 10).map((product) => ({
          id: product._id.toString(),
          name: product.name,
          size: product.size ?? "",
          category: product.category ?? "",
          stockQty: product.stockQty,
          reorderLevel: product.reorderLevel,
          salePrice: product.salePrice,
          costPrice: product.costPrice,
        })),
      };
    },
  });

  const listLowStockTool = defineTool({
    name: "listLowStock",
    description:
      "List all active products whose current stock is at or below their reorder level.",
    parameters: {
      type: "object",
      properties: {},
    },
    schema: z.object({}),
    execute: async () => {
      const items = await getLowStockProducts();
      return { count: items.length, items };
    },
  });

  const predictStockoutTool = defineTool({
    name: "predictStockout",
    description:
      "Find products likely to run out of stock within the given number of days based on recent 14-day average daily sales.",
    parameters: {
      type: "object",
      properties: {
        days: {
          type: "integer",
          description: "Number of days ahead to check (default 7).",
        },
      },
    },
    schema: z.object({
      days: z.number().int().min(1).max(90).default(config.lowStockDaysThreshold),
    }),
    execute: async ({ days }) => {
      const allForecasts = await getStockoutForecast({
        alertDaysThreshold: days,
      });
      const atRisk = allForecasts.filter(
        (item) =>
          item.status === "out_of_stock" ||
          (item.daysLeft !== null && item.daysLeft <= days)
      );
      return { daysThreshold: days, count: atRisk.length, items: atRisk };
    },
  });

  const topSellersTool = defineTool({
    name: "topSellers",
    description:
      "Get the best selling products by quantity sold and revenue for a period.",
    parameters: {
      type: "object",
      properties: {
        period: {
          type: "string",
          enum: ANALYTICS_PERIODS,
          description: "Time window: today, 7d, 30d, or 90d.",
        },
        limit: {
          type: "integer",
          description: "Max number of products to return (1-20, default 5).",
        },
      },
      required: ["period"],
    },
    schema: z.object({
      period: periodSchema,
      limit: z.number().int().min(1).max(20).default(5),
    }),
    execute: async ({ period, limit }) => {
      const items = await getTopSellers(resolvePeriodRange(period), limit);
      return { period, items };
    },
  });

  const mostReturnedTool = defineTool({
    name: "mostReturned",
    description:
      "Get products with the highest returned quantities and return rates for a period.",
    parameters: {
      type: "object",
      properties: {
        period: {
          type: "string",
          enum: ANALYTICS_PERIODS,
          description: "Time window: today, 7d, 30d, or 90d.",
        },
        limit: {
          type: "integer",
          description: "Max number of products to return (1-20, default 5).",
        },
      },
      required: ["period"],
    },
    schema: z.object({
      period: periodSchema,
      limit: z.number().int().min(1).max(20).default(5),
    }),
    execute: async ({ period, limit }) => {
      const items = await getMostReturned(resolvePeriodRange(period), limit);
      return { period, items };
    },
  });

  const profitSummaryTool = defineTool({
    name: "profitSummary",
    description:
      "Get total revenue, cost, profit, number of sales, and units sold for a period.",
    parameters: {
      type: "object",
      properties: {
        period: {
          type: "string",
          enum: ANALYTICS_PERIODS,
          description: "Time window: today, 7d, 30d, or 90d.",
        },
      },
      required: ["period"],
    },
    schema: z.object({
      period: periodSchema,
    }),
    execute: async ({ period }) => {
      const summary = await getProfitSummary(resolvePeriodRange(period));
      return { period, ...summary };
    },
  });

  const demandTrendTool = defineTool({
    name: "demandTrend",
    description:
      "Get daily or weekly sales trend for a specific product over a period.",
    parameters: {
      type: "object",
      properties: {
        productName: {
          type: "string",
          description: "Product name or alias.",
        },
        period: {
          type: "string",
          enum: ANALYTICS_PERIODS,
          description: "Time window: today, 7d, 30d, or 90d.",
        },
      },
      required: ["productName", "period"],
    },
    schema: z.object({
      productName: z.string().trim().min(1),
      period: periodSchema,
    }),
    execute: async ({ productName, period }) => {
      const bucket = period === "90d" ? "week" : "day";
      return getDemandTrend(productName, resolvePeriodRange(period), bucket);
    },
  });

  const reorderSuggestionsTool = defineTool({
    name: "reorderSuggestions",
    description:
      "Get recommended products and quantities to reorder based on 14-day sales pace and target days of cover.",
    parameters: {
      type: "object",
      properties: {},
    },
    schema: z.object({}),
    execute: async () => {
      const items = await getReorderSuggestions({
        coverDays: config.reorderCoverDays,
      });
      return {
        coverDays: config.reorderCoverDays,
        count: items.length,
        items: items.slice(0, 15),
      };
    },
  });

  return [
    getStockTool,
    listLowStockTool,
    predictStockoutTool,
    topSellersTool,
    mostReturnedTool,
    profitSummaryTool,
    demandTrendTool,
    reorderSuggestionsTool,
  ];
}
