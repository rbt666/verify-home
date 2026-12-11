import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { defineConfig, type Plugin } from "vite";

const skills = new URL("../../skills/", import.meta.url);

/** The same files a server hands out under /agent/. */
const agentFiles: Plugin = {
  name: "agent-files",
  generateBundle() {
    for (const file of ["install.sh", "verify-home/SKILL.md", "verify-home/scripts/verify-home.sh"]) {
      this.emitFile({ type: "asset", fileName: `agent/${file.split("/").at(-1)}`, source: readFileSync(new URL(file, skills)) });
    }
  }
};

/** The page holds a GitHub token, so it may run only its own scripts and talk only to GitHub. */
const contentSecurityPolicy: Plugin = {
  name: "content-security-policy",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        content:
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; " +
          "connect-src https://api.github.com; frame-src 'self'; base-uri 'none'; form-action 'none'"
      },
      injectTo: "head-prepend"
    }
  ]
};

// The demo reuses the checklist interface from apps/web, so both always look the same.
export default defineConfig({
  base: "./",
  plugins: [agentFiles, contentSecurityPolicy],
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@verify-home/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url))
    },
    dedupe: ["react", "react-dom", "zod"]
  }
});
