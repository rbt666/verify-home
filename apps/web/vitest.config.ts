import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Web 组件测试：jsdom 环境 + React 自动 JSX 运行时（走 esbuild，无需 babel 插件）。
export default defineConfig({
  esbuild: {
    jsx: "automatic",
    jsxImportSource: "react"
  },
  resolve: {
    alias: {
      // shared 包尚未构建 dist，测试时直接指向源码，保持与后端同一类型来源。
      "@verify-home/shared": fileURLToPath(
        new URL("../../packages/shared/src/index.ts", import.meta.url)
      )
    }
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.{spec,test}.{ts,tsx}"],
    exclude: ["node_modules", "dist", ".next"]
  }
});
