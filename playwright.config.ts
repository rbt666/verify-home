import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: { locale: "zh-CN", baseURL: "http://127.0.0.1:4088" },
  // With VERIFY_SETUP_URL the tests target a running deployment and need no local server.
  ...(process.env.VERIFY_SETUP_URL
    ? {}
    : {
        webServer: [
          {
            command: "pnpm --filter @verify-home/api exec tsx ../../tests/e2e/server.ts",
            url: "http://127.0.0.1:4088/health",
            reuseExistingServer: false
          },
          {
            command: "pnpm --filter @verify-home/pages preview",
            url: "http://127.0.0.1:4089/",
            reuseExistingServer: false
          }
        ]
      })
});
