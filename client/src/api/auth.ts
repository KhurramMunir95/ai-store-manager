/**
 * Auth API client functions and TypeScript types.
 */
import { apiFetch } from "./client.js";

export interface PublicUser {
  id: string;
  email: string;
  role: "owner";
  shopId: string;
}

export interface PublicShop {
  id: string;
  name: string;
  phone: string;
  address: string;
  openingHours: string;
  publicSlug: string;
  currency: string;
}

export interface AuthSession {
  user: PublicUser;
  shop: PublicShop;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface SetupPayload {
  setupKey: string;
  email: string;
  password: string;
  shopName: string;
  phone: string;
  address?: string;
  openingHours?: string;
  publicSlug?: string;
}

export function fetchCurrentSession(): Promise<AuthSession> {
  return apiFetch<AuthSession>("/api/auth/me");
}

export function loginRequest(payload: LoginPayload): Promise<AuthSession> {
  return apiFetch<AuthSession>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function setupOwnerRequest(payload: SetupPayload): Promise<AuthSession> {
  return apiFetch<AuthSession>("/api/auth/setup", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function logoutRequest(): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>("/api/auth/logout", {
    method: "POST",
  });
}
