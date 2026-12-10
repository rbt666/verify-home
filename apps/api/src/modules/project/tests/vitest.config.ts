import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const repoRoot = fileURLToPath(new URL("../../../../../../", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@verify-home/shared": fileURLToPath(new URL("packages/shared/src/index.ts", `file://${repoRoot}`))
    }
  },
  test: {
    environment: "node",
    include: ["src/modules/project/tests/**/*.spec.ts"]
  }
});
