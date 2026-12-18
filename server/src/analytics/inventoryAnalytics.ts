/**
 * Plain-code inventory analytics: low-stock items, 14-day stock-out forecast,
 * reorder quantity suggestions, and dashboard summary KPIs.
 */
import { Types } from "mongoose";
import { Product } from "../models/Product.js";
import { Sale } from "../models/Sale.js";
import { resolvePeriodRange } from "./dateRange.js";
import { getProfitSummary, type ProfitSummary } from "./salesAnalytics.js";

export interface LowStockItem {
  productId: string;
  name: string;
  size: string;
  category: string;
  stockQty: number;
  reorderLevel: number;
}

export type ForecastStatus =
  | "out_of_stock"
  | "about_to_run_out"
  | "ok"
  | "no_recent_sales";

export interface StockoutForecastItem {
  productId: string;
  name: string;
  size: string;
  stockQty: number;
  soldLast14Days: number;
  avgDailySales: number;
  daysLeft: number | null;
  aboutToRunOut: boolean;
  status: ForecastStatus;
}

export interface ReorderSuggestionItem {
  productId: string;
  name: string;
  size: string;
  stockQty: number;
  avgDailySales: number;
  suggestedQty: number;
  estimatedCost: number;
}

export interface DashboardSummary {
  today: ProfitSummary;
  lowStockCount: number;
  outOfStockCount: number;
  stockoutAlertCount: number;
  activeProductCount: number;
}

async function getSoldQtyByProductSince(
  since: Date,
  until: Date
): Promise<Map<string, number>> {
  const rows = await Sale.aggregate<{
    _id: Types.ObjectId;
    soldQty: number;
  }>([
    {
      $match: {
        createdAt: { $gte: since, $lte: until },
      },
    },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.product",
        soldQty: { $sum: "$items.qty" },
      },
    },
  ]);

  return new Map(rows.map((row) => [row._id.toString(), row.soldQty]));
}

export async function getLowStockProducts(): Promise<LowStockItem[]> {
  const products = await Product.find({
    isActive: true,
    $expr: { $lte: ["$stockQty", "$reorderLevel"] },
  }).sort({ stockQty: 1, name: 1 });

  return products.map((product) => ({
    productId: product._id.toString(),
    name: product.name,
    size: product.size ?? "",
    category: product.category ?? "",
    stockQty: product.stockQty,
    reorderLevel: product.reorderLevel,
  }));
}

export async function getStockoutForecast(options?: {
  lookbackDays?: number;
  alertDaysThreshold?: number;
  now?: Date;
}): Promise<StockoutForecastItem[]> {
  const lookbackDays = options?.lookbackDays ?? 14;
  const alertDaysThreshold = options?.alertDaysThreshold ?? 7;
  const now = options?.now ?? new Date();
  const since = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);

  const [products, soldMap] = await Promise.all([
    Product.find({ isActive: true }).sort({ name: 1 }),
    getSoldQtyByProductSince(since, now),
  ]);

  const items: StockoutForecastItem[] = products.map((product) => {
    const productId = product._id.toString();
    const soldLast14Days = soldMap.get(productId) ?? 0;
    const rawAvg = soldLast14Days / lookbackDays;
    const avgDailySales = Number(rawAvg.toFixed(2));

    if (rawAvg === 0) {
      return {
        productId,
        name: product.name,
        size: product.size ?? "",
        stockQty: product.stockQty,
        soldLast14Days: 0,
        avgDailySales: 0,
        daysLeft: null,
        aboutToRunOut: false,
        status: product.stockQty === 0 ? "out_of_stock" : "no_recent_sales",
      };
    }

    const daysLeft = Number((product.stockQty / rawAvg).toFixed(1));
    const aboutToRunOut = daysLeft <= alertDaysThreshold;
    const status: ForecastStatus =
      product.stockQty === 0
        ? "out_of_stock"
        : aboutToRunOut
          ? "about_to_run_out"
          : "ok";

    return {
      productId,
      name: product.name,
      size: product.size ?? "",
      stockQty: product.stockQty,
      soldLast14Days,
      avgDailySales,
      daysLeft,
      aboutToRunOut,
      status,
    };
  });

  // Order urgent items first, then active items by daysLeft, then no_recent_sales.
  return items.sort((a, b) => {
    if (a.daysLeft === null && b.daysLeft === null) {
      return a.stockQty - b.stockQty || a.name.localeCompare(b.name);
    }
    if (a.daysLeft === null) return 1;
    if (b.daysLeft === null) return -1;
    return a.daysLeft - b.daysLeft || a.name.localeCompare(b.name);
  });
}

export async function getReorderSuggestions(options?: {
  lookbackDays?: number;
  coverDays?: number;
  now?: Date;
}): Promise<ReorderSuggestionItem[]> {
  const lookbackDays = options?.lookbackDays ?? 14;
  const coverDays = options?.coverDays ?? 14;
  const now = options?.now ?? new Date();
  const since = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);

  const [products, soldMap] = await Promise.all([
    Product.find({ isActive: true }).sort({ name: 1 }),
    getSoldQtyByProductSince(since, now),
  ]);

  const suggestions: ReorderSuggestionItem[] = [];

  for (const product of products) {
    const productId = product._id.toString();
    const soldQty = soldMap.get(productId) ?? 0;
    const rawAvg = soldQty / lookbackDays;
    const suggestedQty = Math.max(
      0,
      Math.ceil(rawAvg * coverDays - product.stockQty)
    );

    if (suggestedQty > 0) {
      suggestions.push({
        productId,
        name: product.name,
        size: product.size ?? "",
        stockQty: product.stockQty,
        avgDailySales: Number(rawAvg.toFixed(2)),
        suggestedQty,
        estimatedCost: suggestedQty * product.costPrice,
      });
    }
  }

  return suggestions.sort(
    (a, b) => b.suggestedQty - a.suggestedQty || a.name.localeCompare(b.name)
  );
}

export async function getDashboardSummary(options: {
  lowStockDaysThreshold: number;
  now?: Date;
}): Promise<DashboardSummary> {
  const now = options.now ?? new Date();
  const todayRange = resolvePeriodRange("today", now);

  const [today, lowStockItems, forecastItems, activeProductCount] =
    await Promise.all([
      getProfitSummary(todayRange),
      getLowStockProducts(),
      getStockoutForecast({
        alertDaysThreshold: options.lowStockDaysThreshold,
        now,
      }),
      Product.countDocuments({ isActive: true }),
    ]);

  const outOfStockCount = lowStockItems.filter(
    (item) => item.stockQty === 0
  ).length;
  const stockoutAlertCount = forecastItems.filter(
    (item) => item.aboutToRunOut
  ).length;

  return {
    today,
    lowStockCount: lowStockItems.length,
    outOfStockCount,
    stockoutAlertCount,
    activeProductCount,
  };
}
