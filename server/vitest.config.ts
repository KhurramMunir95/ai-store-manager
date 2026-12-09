import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.ts"],
    hookTimeout: 60000,
    testTimeout: 30000,
    fileParallelism: false,
  },
});
