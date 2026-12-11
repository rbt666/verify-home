import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

// The demo reuses the checklist interface from apps/web, so both always look the same.
export default defineConfig({
  base: "./",
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@verify-home/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url))
    },
    dedupe: ["react", "react-dom", "zod"]
  }
});
