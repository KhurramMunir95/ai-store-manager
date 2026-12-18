/**
 * Analytics API client functions and TypeScript response types.
 */
import { apiFetch } from "./client.js";

export type AnalyticsPeriod = "today" | "7d" | "30d" | "90d";

export interface ProfitSummary {
  revenue: number;
  cost: number;
  profit: number;
  saleCount: number;
  unitsSold: number;
}

export interface DashboardSummaryResponse {
  today: ProfitSummary;
  lowStockCount: number;
  outOfStockCount: number;
  stockoutAlertCount: number;
  activeProductCount: number;
}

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

export function fetchDashboardSummary(): Promise<DashboardSummaryResponse> {
  return apiFetch<DashboardSummaryResponse>("/api/analytics/summary");
}

export function fetchTopSellers(
  period: AnalyticsPeriod,
  limit = 8
): Promise<{ period: AnalyticsPeriod; items: TopSellerItem[] }> {
  return apiFetch<{ period: AnalyticsPeriod; items: TopSellerItem[] }>(
    `/api/analytics/top-sellers?period=${period}&limit=${limit}`
  );
}

export function fetchMostReturned(
  period: AnalyticsPeriod,
  limit = 8
): Promise<{ period: AnalyticsPeriod; items: MostReturnedItem[] }> {
  return apiFetch<{ period: AnalyticsPeriod; items: MostReturnedItem[] }>(
    `/api/analytics/most-returned?period=${period}&limit=${limit}`
  );
}

export function fetchLowStock(): Promise<{ items: LowStockItem[] }> {
  return apiFetch<{ items: LowStockItem[] }>("/api/analytics/low-stock");
}

export function fetchStockoutForecast(): Promise<{
  thresholdDays: number;
  items: StockoutForecastItem[];
}> {
  return apiFetch<{ thresholdDays: number; items: StockoutForecastItem[] }>(
    "/api/analytics/stockout-forecast"
  );
}

export function fetchProfitSummary(
  period: AnalyticsPeriod
): Promise<{ period: AnalyticsPeriod } & ProfitSummary> {
  return apiFetch<{ period: AnalyticsPeriod } & ProfitSummary>(
    `/api/analytics/profit?period=${period}`
  );
}
