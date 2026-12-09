/**
 * Product API client functions and TypeScript types.
 */
import { apiFetch } from "./client.js";

export interface Product {
  _id: string;
  name: string;
  size: string;
  category: string;
  aliases: string[];
  sku?: string;
  costPrice: number;
  salePrice: number;
  stockQty: number;
  reorderLevel: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductPayload {
  name: string;
  size?: string;
  category?: string;
  aliases?: string[];
  sku?: string;
  costPrice: number;
  salePrice: number;
  stockQty?: number;
  reorderLevel?: number;
}

export interface UpdateProductPayload {
  name?: string;
  size?: string;
  category?: string;
  aliases?: string[];
  sku?: string;
  costPrice?: number;
  salePrice?: number;
  reorderLevel?: number;
  isActive?: boolean;
}

export function fetchProducts(params: {
  q?: string;
  includeInactive?: boolean;
}): Promise<{ products: Product[] }> {
  const searchParams = new URLSearchParams();
  if (params.q && params.q.trim().length > 0) {
    searchParams.set("q", params.q.trim());
  }
  if (params.includeInactive) {
    searchParams.set("includeInactive", "true");
  }
  const qs = searchParams.toString();
  return apiFetch<{ products: Product[] }>(
    qs ? `/api/products?${qs}` : "/api/products"
  );
}

export function createProductRequest(
  payload: CreateProductPayload
): Promise<{ product: Product }> {
  return apiFetch<{ product: Product }>("/api/products", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateProductRequest(
  id: string,
  payload: UpdateProductPayload
): Promise<{ product: Product }> {
  return apiFetch<{ product: Product }>(`/api/products/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function softDeleteProductRequest(
  id: string
): Promise<{ product: Product }> {
  return apiFetch<{ product: Product }>(`/api/products/${id}`, {
    method: "DELETE",
  });
}

export function restockProductRequest(
  id: string,
  payload: { qty: number; note?: string }
): Promise<{ product: Product }> {
  return apiFetch<{ product: Product }>(`/api/products/${id}/restock`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
