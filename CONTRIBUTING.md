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

To test the GitHub mode against a real repository. The test leaves a checklist and a page behind, so use a repository for testing:

```bash
VERIFY_GITHUB_REPO=you/test-data GH_TOKEN="$(gh auth token)" pnpm exec playwright test github
```

## Layout

| Path | Contents |
| --- | --- |
| `apps/api` | Node.js API |
| `apps/web` | Next.js interface |
| `apps/pages` | Static site on GitHub Pages: the demo and the GitHub mode. Reuses the checklist interface from `apps/web` |
| `apps/worker` | Placeholder for background jobs, unused |
| `packages/shared` | Schemas, enums and error codes |
| `packages/database` | Prisma schema and migrations |
| `packages/storage` | Local disk and S3 storage |
| `skills` | The agent skill and its installer, served under `/agent/` by the web app and the static site |

### Self-hosted server

```mermaid
flowchart TD
  A["Agent machine<br/>skill + shell script"] -->|"push checklist, read results"| W
  U["Browser"] -->|"review, add screenshots"| W
  subgraph D["Docker Compose"]
    W["Web server, Next.js<br/>the only exposed port"] -->|"forwards API requests"| P["API server, Node.js"]
    P --> DB[("PostgreSQL<br/>accounts, checklists, results")]
    P --> F[("File storage<br/>screenshots, uploads, previews")]
  end
```

### GitHub mode

There is no server. The agent's script and the page both use the GitHub API on the same files:

| File | Written by | Contents |
| --- | --- | --- |
| `checklists/<slug>/checklist.json` | Agent | What to check |
| `checklists/<slug>/feedback.json` | Both | What the agent reads. Every push resets it, handing back fills it in |
| `checklists/<slug>/results.json` | Page | Every result, with a fingerprint of the item it belongs to, so that changed items are reset |
| `checklists/<slug>/screenshots/` | Page | Attached images |
| `previews/<id>.html` | Agent | Published pages, shown in a sandbox |

Design notes, in Chinese: [module boundaries](docs/module-boundaries.md), [testing](docs/testing-strategy.md), [original design](docs/technical-design.md).
