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
    },
    fileParallelism: false,
  },
});
