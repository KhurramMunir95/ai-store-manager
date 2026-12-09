/**
 * Sales API client functions and TypeScript types.
 */
import { apiFetch } from "./client.js";

export interface SaleItem {
  product: string;
  name: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
}

export interface Sale {
  _id: string;
  items: SaleItem[];
  totalAmount: number;
  totalCost: number;
  isDemo?: boolean;
  createdAt: string;
}

export interface SaleDetailResponse {
  sale: Sale;
  returnedQtyByProduct: Record<string, number>;
}

export function fetchSales(limit = 50): Promise<{ sales: Sale[] }> {
  return apiFetch<{ sales: Sale[] }>(`/api/sales?limit=${limit}`);
}

export function fetchSaleById(id: string): Promise<SaleDetailResponse> {
  return apiFetch<SaleDetailResponse>(`/api/sales/${id}`);
}

export function createSaleRequest(
  items: Array<{ productId: string; qty: number }>
): Promise<{ sale: Sale }> {
  return apiFetch<{ sale: Sale }>("/api/sales", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}
