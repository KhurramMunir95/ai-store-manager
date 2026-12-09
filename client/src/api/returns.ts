/**
 * Returns API client functions and TypeScript types.
 */
import { apiFetch } from "./client.js";

export interface ReturnRecord {
  _id: string;
  sale: string;
  product: string;
  productName: string;
  qty: number;
  reason: string;
  restocked: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export interface CreateReturnPayload {
  saleId: string;
  productId: string;
  qty: number;
  reason: string;
  damaged?: boolean;
}

export function fetchReturns(limit = 50): Promise<{ returns: ReturnRecord[] }> {
  return apiFetch<{ returns: ReturnRecord[] }>(`/api/returns?limit=${limit}`);
}

export function createReturnRequest(
  payload: CreateReturnPayload
): Promise<{ return: ReturnRecord }> {
  return apiFetch<{ return: ReturnRecord }>("/api/returns", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
