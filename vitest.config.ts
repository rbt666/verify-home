import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@verify-home/database/testing": new URL("./packages/database/src/testing/index.ts", import.meta.url)
        .pathname,
      "@verify-home/database": new URL("./packages/database/src/index.ts", import.meta.url).pathname,
      "@verify-home/shared": new URL("./packages/shared/src/index.ts", import.meta.url).pathname,
      "@verify-home/storage": new URL("./packages/storage/src/index.ts", import.meta.url).pathname
    }
  },
  test: {
    globals: true,
    environment: "node",
    include: ["**/*.spec.ts", "**/*.test.ts"],
    exclude: ["node_modules", "dist", ".next"]
  }
});
