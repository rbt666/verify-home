# Contributing

Issues and pull requests in English or Chinese are welcome. For anything larger than a fix, open an issue first so we can agree on the direction. This is a personal project and replies may take a while.

## Setup

You need Node.js 22+, pnpm 9.15.4 and PostgreSQL.

```bash
pnpm install
cp .env.example .env        # set DATABASE_URL
set -a; . ./.env; set +a
pnpm build
bash deploy/start.sh        # migrates the database, then starts the API and the web app
```

## Checks

```bash
pnpm typecheck
pnpm test
pnpm test:e2e
```

Database tests run only when `TEST_DATABASE_URL` points to a database **used for nothing else, because the tests empty it**.

To test the whole flow against a fresh deployment, including the skill installation:

```bash
VERIFY_SETUP_URL='<setup link from the log>' pnpm exec playwright test first-run
```

## Layout

| Path | Contents |
| --- | --- |
| `apps/api` | Node.js API |
| `apps/web` | Next.js interface |
| `apps/pages` | Static demo on GitHub Pages, reuses the checklist interface from `apps/web` |
| `apps/worker` | Placeholder for background jobs, unused |
| `packages/shared` | Schemas, enums and error codes |
| `packages/database` | Prisma schema and migrations |
| `packages/storage` | Local disk and S3 storage |
| `skills` | The agent skill and its installer, served by the web app under `/agent/` |

Design notes, in Chinese: [module boundaries](docs/module-boundaries.md), [testing](docs/testing-strategy.md), [original design](docs/technical-design.md).
