#!/usr/bin/env bash
# Runs migrations, then the API and the web server. Run `pnpm build` first.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DATABASE_URL:?DATABASE_URL is required}"

if [ "${VERIFY_HOME_RUN_MIGRATIONS:-1}" = "1" ]; then
  packages/database/node_modules/.bin/prisma migrate deploy \
    --schema packages/database/prisma/schema.prisma
fi

HOST="${VERIFY_HOME_API_HOST:-127.0.0.1}" PORT="${VERIFY_HOME_API_PORT:-4000}" \
  node apps/api/dist/apps/api/src/app/server.js &
api_pid=$!

HOSTNAME="${VERIFY_HOME_WEB_HOST:-0.0.0.0}" PORT="${VERIFY_HOME_WEB_PORT:-3000}" \
  node apps/web/.next/standalone/apps/web/server.js &
web_pid=$!

cleanup() {
  kill "$api_pid" "$web_pid" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

# If either process dies, stop the other so the supervisor restarts both.
exit_code=0
wait -n "$api_pid" "$web_pid" || exit_code=$?
exit "$exit_code"
