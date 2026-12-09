/**
 * Thin Express routes for owner setup, login, logout, and current session (/api/auth/*).
 * Validates inputs with Zod and delegates business logic to authService.
 */
import { Router, type CookieOptions, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { AUTH_COOKIE_NAME, requireAuth } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import {
  getCurrentOwner,
  loginOwner,
  setupInitialOwner,
  signAuthToken,
} from "../services/authService.js";

export interface AuthRouterOptions {
  jwtSecret: string;
  setupKey: string | undefined;
  isProduction: boolean;
}

const setupSchema = z.object({
  setupKey: z.string().min(1, "Setup key is required"),
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  shopName: z.string().trim().min(1, "Shop name is required"),
  phone: z.string().trim().min(1, "Shop phone is required"),
  address: z.string().trim().optional(),
  openingHours: z.string().trim().optional(),
  publicSlug: z.string().trim().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

function buildCookieOptions(isProduction: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export function createAuthRouter(options: AuthRouterOptions): Router {
  const router = Router();
  const cookieOptions = buildCookieOptions(options.isProduction);

  router.post(
    "/setup",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const input = setupSchema.parse(req.body);
        const result = await setupInitialOwner(input, options.setupKey);
        const token = signAuthToken(
          {
            userId: result.user.id,
            role: result.user.role,
            shopId: result.user.shopId,
            email: result.user.email,
          },
          options.jwtSecret
        );

        res.cookie(AUTH_COOKIE_NAME, token, cookieOptions);
        res.status(201).json(result);
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.post(
    "/login",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const input = loginSchema.parse(req.body);
        const result = await loginOwner(input.email, input.password);
        const token = signAuthToken(
          {
            userId: result.user.id,
            role: result.user.role,
            shopId: result.user.shopId,
            email: result.user.email,
          },
          options.jwtSecret
        );

        res.cookie(AUTH_COOKIE_NAME, token, cookieOptions);
        res.status(200).json(result);
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  router.post("/logout", (_req: Request, res: Response): void => {
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: "lax",
      secure: options.isProduction,
      path: "/",
    });
    res.status(200).json({ ok: true });
  });

  router.get(
    "/me",
    requireAuth(options.jwtSecret),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.authUser) {
          throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }
        const result = await getCurrentOwner(req.authUser.userId);
        res.status(200).json(result);
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  return router;
}
