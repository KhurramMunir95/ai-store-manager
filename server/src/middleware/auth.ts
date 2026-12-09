/**
 * JWT cookie authentication middleware for owner-only routes.
 * Verifies the httpOnly token cookie and attaches req.authUser.
 */
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "./errorHandler.js";

export const AUTH_COOKIE_NAME = "token";

export interface AuthUser {
  userId: string;
  role: "owner";
  shopId: string;
  email: string;
}

declare module "express-serve-static-core" {
  interface Request {
    authUser?: AuthUser;
  }
}

interface TokenClaims {
  sub?: unknown;
  role?: unknown;
  shopId?: unknown;
  email?: unknown;
}

export function requireAuth(jwtSecret: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token: unknown = req.cookies?.[AUTH_COOKIE_NAME];
    if (typeof token !== "string" || token.length === 0) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }

    try {
      const decoded = jwt.verify(token, jwtSecret) as TokenClaims;
      if (
        typeof decoded.sub !== "string" ||
        decoded.role !== "owner" ||
        typeof decoded.shopId !== "string" ||
        typeof decoded.email !== "string"
      ) {
        next(new AppError(401, "UNAUTHORIZED", "Invalid session token"));
        return;
      }

      req.authUser = {
        userId: decoded.sub,
        role: decoded.role,
        shopId: decoded.shopId,
        email: decoded.email,
      };
      next();
    } catch {
      next(new AppError(401, "UNAUTHORIZED", "Invalid or expired session"));
    }
  };
}
