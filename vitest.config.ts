import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  resolve: {
    tsconfigPaths: true,
  },

  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],

    // Keep tests sequential while sharing Redis infrastructure.
    fileParallelism: false,

    // Undo vi.spyOn() between tests.
    restoreMocks: true,

    // Load .env, .env.local, .env.test, .env.test.local.
    // Real process.env values take precedence.
    env: loadEnv(mode, process.cwd(), ""),
  },
}));
