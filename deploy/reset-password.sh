#!/usr/bin/env bash
# Usage: bash deploy/reset-password.sh <email>
set -euo pipefail
cd "$(dirname "$0")/.."
exec node apps/api/dist/apps/api/src/app/reset-password.js "$@"
