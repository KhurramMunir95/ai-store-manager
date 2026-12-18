/**
 * Thin Express routes for owner AI chat (/api/chat/owner).
 * Validates input with Zod and delegates tool-calling execution to chatLoop.
 */
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { runChatLoop } from "../ai/chatLoop.js";
import { buildOwnerSystemPrompt } from "../ai/prompts/owner.js";
import type { LLMProvider } from "../ai/provider/types.js";
import { createOwnerTools } from "../ai/tools/owner/index.js";
import { AppError } from "../middleware/errorHandler.js";
import { Shop } from "../models/Shop.js";

export interface OwnerChatRouterOptions {
  llmProvider?: LLMProvider;
  lowStockDaysThreshold: number;
  reorderCoverDays: number;
}

const ownerChatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Message is required")
    .max(1000, "Message must be under 1000 characters"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(2000),
      })
    )
    .max(10)
    .optional(),
});

export function createOwnerChatRouter(
  options: OwnerChatRouterOptions
): Router {
  const router = Router();

  router.post(
    "/owner",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!options.llmProvider) {
          throw new AppError(
            503,
            "AI_NOT_CONFIGURED",
            "AI provider is not configured on this server"
          );
        }
        if (!req.authUser) {
          throw new AppError(401, "UNAUTHORIZED", "Authentication required");
        }

        const input = ownerChatSchema.parse(req.body);
        const shop = await Shop.findById(req.authUser.shopId).select("name");
        const shopName = shop?.name ?? "Your Store";

        const result = await runChatLoop({
          provider: options.llmProvider,
          channel: "owner",
          system: buildOwnerSystemPrompt(shopName),
          userMessage: input.message,
          history: input.history,
          tools: createOwnerTools({
            lowStockDaysThreshold: options.lowStockDaysThreshold,
            reorderCoverDays: options.reorderCoverDays,
          }),
        });

        res.status(200).json({
          reply: result.reply,
          toolsCalled: result.toolsCalled,
          usedFallback: result.usedFallback,
        });
      } catch (err: unknown) {
        next(err);
      }
    }
  );

  return router;
}
