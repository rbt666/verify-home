#!/bin/sh
# Used by the Dockerfile only: drops dependency files the container never loads.
# Must run on Alpine (musl) with the repository layout under the current directory.
set -eu
store=node_modules/.pnpm

# Type declarations and source maps.
find "$store" -type f \( -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' -o -name '*.map' \) -delete

# Optional peer of Prisma, only used to load a TypeScript config file.
rm -rf "$store"/typescript@*

# Prisma runs on its native engine here. The WebAssembly engines are for edge
# runtimes and other databases, and the CLI only needs the schema engine to migrate.
rm -f "$store"/@prisma+client@*/node_modules/@prisma/client/runtime/*.wasm-base64.* \
  "$store"/@prisma+client@*/node_modules/.prisma/client/*.wasm \
  "$store"/prisma@*/node_modules/prisma/build/query_*.wasm \
  "$store"/prisma@*/node_modules/prisma/libquery_engine-*

# glibc builds of sharp; Alpine uses the musl ones.
rm -rf "$store"/@img+sharp-linux-* "$store"/@img+sharp-libvips-linux-*

# Next.js only needs sharp for image optimization, which is turned off.
web=apps/web/.next/standalone/node_modules/.pnpm
rm -rf "$web"/@img+* "$web"/sharp@*

# Remove links that now point nowhere.
find node_modules apps packages -type l ! -exec test -e {} \; -delete
