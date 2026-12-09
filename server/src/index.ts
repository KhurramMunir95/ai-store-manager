/**
 * Server entry point: validates environment, connects to MongoDB, and starts HTTP server.
 */
import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { getEnv } from "./config/env.js";

async function start(): Promise<void> {
  const env = getEnv();
  await connectDatabase(env.MONGODB_URI);
  console.log("Connected to MongoDB");

  const app = createApp({
    clientUrl: env.CLIENT_URL,
    jwtSecret: env.JWT_SECRET,
    setupKey: env.SETUP_KEY,
    isProduction: env.NODE_ENV === "production",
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
