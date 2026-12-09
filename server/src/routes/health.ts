/**
 * Health check route for uptime monitoring and verifying API + DB status.
 */
import { Router } from "express";
import { getDatabaseStatus } from "../config/db.js";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.status(200).json({
    status: "ok",
    database: getDatabaseStatus(),
    timestamp: new Date().toISOString(),
  });
});
