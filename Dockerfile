FROM node:22-alpine AS build
RUN apk add --no-cache openssl && npm install -g pnpm@9.15.4
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
COPY packages/storage/package.json packages/storage/
COPY packages/database/prisma packages/database/prisma
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Everything the running container needs, and nothing else. The web server is
# self-contained, so only the API's production dependencies are installed.
FROM node:22-alpine AS assemble
RUN apk add --no-cache openssl && npm install -g pnpm@9.15.4
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
COPY packages/storage/package.json packages/storage/
COPY packages/database/prisma packages/database/prisma
RUN pnpm install --prod --frozen-lockfile --filter "@verify-home/api..." \
  && packages/database/node_modules/.bin/prisma generate --schema packages/database/prisma/schema.prisma
COPY --from=build /app/packages/database/dist packages/database/dist
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/storage/dist packages/storage/dist
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/.next/standalone apps/web/.next/standalone
COPY deploy/start.sh deploy/reset-password.sh deploy/
COPY LICENSE ./
COPY deploy/prune-image.sh /tmp/
# The build context keeps host permissions, which may hide files from the node user.
RUN sh /tmp/prune-image.sh && chmod -R a+rX .

FROM node:22-alpine
RUN apk add --no-cache bash openssl && mkdir -p /data/storage && chown -R node:node /data
WORKDIR /app
COPY --from=assemble /app ./
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 VERIFY_HOME_STORAGE_DIR=/data/storage
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/auth/session').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["bash", "deploy/start.sh"]
