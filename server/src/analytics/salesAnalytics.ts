/**
 * Plain-code sales, profit, return-rate, and demand-trend analytics queries.
 * All numbers come directly from MongoDB aggregations (never computed by AI).
 */
import { Types } from "mongoose";
import { Product } from "../models/Product.js";
import { Return } from "../models/Return.js";
import { Sale } from "../models/Sale.js";
import type { DateRange } from "./dateRange.js";

export interface TopSellerItem {
  productId: string;
  name: string;
  soldQty: number;
  revenue: number;
  profit: number;
}

export interface MostReturnedItem {
  productId: string;
  name: string;
  returnedQty: number;
  damagedQty: number;
  soldQty: number;
  returnRate: number | null;
}

export interface ProfitSummary {
  revenue: number;
  cost: number;
  profit: number;
  saleCount: number;
  unitsSold: number;
}

export interface DemandTrendPoint {
  period: string;
  soldQty: number;
  revenue: number;
}

export interface DemandTrendResult {
  product: {
    id: string;
    name: string;
    size: string;
  } | null;
  points: DemandTrendPoint[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getTopSellers(
  range: DateRange,
  limit = 10
): Promise<TopSellerItem[]> {
  const rows = await Sale.aggregate<{
    _id: Types.ObjectId;
    name: string;
    soldQty: number;
    revenue: number;
    profit: number;
  }>([
    {
      $match: {
        createdAt: { $gte: range.start, $lte: range.end },
      },
    },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.product",
        name: { $last: "$items.name" },
        soldQty: { $sum: "$items.qty" },
        revenue: {
          $sum: { $multiply: ["$items.unitPrice", "$items.qty"] },
        },
        profit: {
          $sum: {
            $multiply: [
              { $subtract: ["$items.unitPrice", "$items.unitCost"] },
              "$items.qty",
            ],
          },
        },
      },
    },
    { $sort: { soldQty: -1, revenue: -1 } },
    { $limit: limit },
  ]);

  return rows.map((row) => ({
    productId: row._id.toString(),
    name: row.name,
    soldQty: row.soldQty,
    revenue: row.revenue,
    profit: row.profit,
  }));
}

export async function getMostReturned(
  range: DateRange,
  limit = 10
): Promise<MostReturnedItem[]> {
  const returnRows = await Return.aggregate<{
    _id: Types.ObjectId;
    name: string;
    returnedQty: number;
    damagedQty: number;
  }>([
    {
      $match: {
        createdAt: { $gte: range.start, $lte: range.end },
      },
    },
    {
      $group: {
        _id: "$product",
        name: { $last: "$productName" },
        returnedQty: { $sum: "$qty" },
        damagedQty: {
          $sum: { $cond: [{ $eq: ["$restocked", false] }, "$qty", 0] },
        },
      },
    },
    { $sort: { returnedQty: -1 } },
    { $limit: limit },
  ]);

  if (returnRows.length === 0) {
    return [];
  }

  const productIds = returnRows.map((row) => row._id);
  const soldRows = await Sale.aggregate<{
    _id: Types.ObjectId;
    soldQty: number;
  }>([
    {
      $match: {
        createdAt: { $gte: range.start, $lte: range.end },
        "items.product": { $in: productIds },
      },
    },
    { $unwind: "$items" },
    {
      $match: {
        "items.product": { $in: productIds },
      },
    },
    {
      $group: {
        _id: "$items.product",
        soldQty: { $sum: "$items.qty" },
      },
    },
  ]);

  const soldByProduct = new Map(
    soldRows.map((row) => [row._id.toString(), row.soldQty])
  );

  return returnRows.map((row) => {
    const productId = row._id.toString();
    const soldQty = soldByProduct.get(productId) ?? 0;
    const returnRate =
      soldQty > 0 ? Number((row.returnedQty / soldQty).toFixed(4)) : null;

    return {
      productId,
      name: row.name,
      returnedQty: row.returnedQty,
      damagedQty: row.damagedQty,
      soldQty,
      returnRate,
    };
  });
}

export async function getProfitSummary(
  range: DateRange
): Promise<ProfitSummary> {
  const [itemTotals, saleCount] = await Promise.all([
    Sale.aggregate<{
      revenue: number;
      cost: number;
      profit: number;
      unitsSold: number;
    }>([
      {
        $match: {
          createdAt: { $gte: range.start, $lte: range.end },
        },
      },
      { $unwind: "$items" },
      {
        $group: {
          _id: null,
          revenue: {
            $sum: { $multiply: ["$items.unitPrice", "$items.qty"] },
          },
          cost: {
            $sum: { $multiply: ["$items.unitCost", "$items.qty"] },
          },
          profit: {
            $sum: {
              $multiply: [
                { $subtract: ["$items.unitPrice", "$items.unitCost"] },
                "$items.qty",
              ],
            },
          },
          unitsSold: { $sum: "$items.qty" },
        },
      },
    ]),
    Sale.countDocuments({
      createdAt: { $gte: range.start, $lte: range.end },
    }),
  ]);

  const totals = itemTotals[0];
  return {
    revenue: totals?.revenue ?? 0,
    cost: totals?.cost ?? 0,
    profit: totals?.profit ?? 0,
    saleCount,
    unitsSold: totals?.unitsSold ?? 0,
  };
}

export async function getDemandTrend(
  productQuery: string,
  range: DateRange,
  bucket: "day" | "week" = "day"
): Promise<DemandTrendResult> {
  const trimmed = productQuery.trim();
  if (trimmed.length === 0) {
    return { product: null, points: [] };
  }

  let product = Types.ObjectId.isValid(trimmed)
    ? await Product.findById(trimmed)
    : null;

  if (!product) {
    const regex = new RegExp(escapeRegex(trimmed), "i");
    product = await Product.findOne({
      isActive: true,
      $or: [{ name: regex }, { aliases: regex }],
    });
  }

  if (!product) {
    return { product: null, points: [] };
  }

  const dateFormat = bucket === "week" ? "%G-W%V" : "%Y-%m-%d";

  const rows = await Sale.aggregate<{
    _id: string;
    soldQty: number;
    revenue: number;
  }>([
    {
      $match: {
        createdAt: { $gte: range.start, $lte: range.end },
        "items.product": product._id,
      },
    },
    { $unwind: "$items" },
    {
      $match: {
        "items.product": product._id,
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: dateFormat,
            date: "$createdAt",
          },
        },
        soldQty: { $sum: "$items.qty" },
        revenue: {
          $sum: { $multiply: ["$items.unitPrice", "$items.qty"] },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  return {
    product: {
      id: product._id.toString(),
      name: product.name,
      size: product.size ?? "",
    },
    points: rows.map((row) => ({
      period: row._id,
      soldQty: row.soldQty,
      revenue: row.revenue,
    })),
  };
}
