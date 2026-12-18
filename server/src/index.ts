/**
 * Server entry point: validates environment, connects to MongoDB, and starts HTTP server.
 */
import { createLLMProvider } from "./ai/provider/index.js";
import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { getEnv } from "./config/env.js";

async function start(): Promise<void> {
  const env = getEnv();
  await connectDatabase(env.MONGODB_URI);
  console.log("Connected to MongoDB");

  const llmProvider = createLLMProvider({
    provider: env.LLM_PROVIDER,
    apiKey: env.LLM_API_KEY,
    model: env.LLM_MODEL,
  });

  const app = createApp({
    clientUrl: env.CLIENT_URL,
    jwtSecret: env.JWT_SECRET,
    setupKey: env.SETUP_KEY,
    isProduction: env.NODE_ENV === "production",
    lowStockDaysThreshold: env.LOW_STOCK_DAYS_THRESHOLD,
    reorderCoverDays: env.REORDER_COVER_DAYS,
    llmProvider,
  });

  const server = app.listen(env.PORT, () => {
    console.log(`Server listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`Received ${signal}, shutting down...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

start().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "Startup failed";
  console.error("Failed to start server:", message);
  process.exit(1);
});
