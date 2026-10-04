import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    environment: "node",
    // Tests import server code, which validates env at load time.
    env: {
      JWT_SECRET: "test-secret",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://unused:unused@localhost:1/unused",
      UPLOADS_DIR: "./uploads-test",
      COOKIE_SECURE: "false",
      // Reminder tests replace fetch; the scan only needs a key to be configured.
      RESEND_API_KEY: "test-key",
    },
    fileParallelism: false,
  },
});
