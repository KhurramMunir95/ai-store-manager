/**
 * Loads and validates server environment variables using Zod.
 * Fails fast on startup if required configuration is missing or invalid.
 */
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(currentDir, "../../.env") });

// Convert empty strings from .env templates (e.g. KEY=) to undefined so optional fields work cleanly.
const emptyToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());

const positiveIntWithDefault = (fallback: number) =>
  z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(fallback)
  );

export const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(65535)
  ),
  MONGODB_URI: z.string().trim().min(1, "MONGODB_URI is required"),
  JWT_SECRET: z.string().trim().min(1, "JWT_SECRET is required"),
  CLIENT_URL: z.string().trim().url("CLIENT_URL must be a valid URL"),

  // Optional setup key required only by POST /api/auth/setup when bootstrapping first owner
  SETUP_KEY: optionalString,

  // Optional until Phase 3/seed-only execution
  SEED_OWNER_PASSWORD: optionalString,

  // Required from Phase 5 (AI core)
  LLM_PROVIDER: z.preprocess(
    emptyToUndefined,
    z.enum(["gemini"], { message: "LLM_PROVIDER must be 'gemini'" })
  ),
  LLM_API_KEY: z.string().trim().min(1, "LLM_API_KEY is required"),
  LLM_MODEL: z.string().trim().min(1, "LLM_MODEL is required"),

  LOW_STOCK_DAYS_THRESHOLD: positiveIntWithDefault(7),
  REORDER_COVER_DAYS: positiveIntWithDefault(14),
  PUBLIC_CHAT_RATE_LIMIT: positiveIntWithDefault(20),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: NodeJS.ProcessEnv): EnvConfig {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return result.data;
}

let cachedEnv: EnvConfig | null = null;

export function getEnv(): EnvConfig {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}
