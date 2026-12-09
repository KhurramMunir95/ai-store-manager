/**
 * Configures the Express application (CORS, cookies, JSON parsing, routes, error handling).
 * Kept separate from index.ts so Supertest can test routes without starting a TCP server.
 */
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createAuthRouter } from "./routes/auth.js";
import { healthRouter } from "./routes/health.js";
import { createProductsRouter } from "./routes/products.js";
import { createReturnsRouter } from "./routes/returns.js";
import { createSalesRouter } from "./routes/sales.js";

export interface CreateAppOptions {
  clientUrl: string;
  jwtSecret: string;
  setupKey?: string;
  isProduction?: boolean;
}

export function createApp(options: CreateAppOptions): Express {
  const app = express();

  app.use(
    cors({
      origin: options.clientUrl,
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));

  app.use("/api/health", healthRouter);
  app.use(
    "/api/auth",
    createAuthRouter({
      jwtSecret: options.jwtSecret,
      setupKey: options.setupKey,
      isProduction: options.isProduction ?? false,
    })
  );
  app.use(
    "/api/products",
    requireAuth(options.jwtSecret),
    createProductsRouter()
  );
  app.use(
    "/api/sales",
    requireAuth(options.jwtSecret),
    createSalesRouter()
  );
  app.use(
    "/api/returns",
    requireAuth(options.jwtSecret),
    createReturnsRouter()
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
