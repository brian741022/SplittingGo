import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // server-only 在測試環境不需要阻擋
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    env: {
      SUPABASE_URL: "http://localhost:54321",
      SUPABASE_SECRET_KEY: "test-secret-key",
      LINE_LOGIN_CHANNEL_ID: "1234567890",
      SESSION_JWT_SECRET: "test-session-secret-that-is-long-enough-123",
    },
  },
});
