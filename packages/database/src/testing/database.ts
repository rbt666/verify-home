import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { PrismaClient } from "@prisma/client";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const schemaPath = resolve(packageRoot, "prisma/schema.prisma");

export type InitializeTestDatabaseOptions = {
  databaseUrl?: string;
  migrate?: boolean;
};

export function getTestDatabaseUrl(databaseUrl = process.env.TEST_DATABASE_URL): string {
  if (!databaseUrl) {
    throw new Error("TEST_DATABASE_URL must be set for database integration tests.");
  }

  return databaseUrl;
}

export function createTestPrismaClient(databaseUrl = getTestDatabaseUrl()): PrismaClient {
  return new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl
      }
    }
  });
}

export async function initializeTestDatabase(
  options: InitializeTestDatabaseOptions = {}
): Promise<PrismaClient> {
  const databaseUrl = getTestDatabaseUrl(options.databaseUrl);

  if (options.migrate !== false) {
    await migrateTestDatabase(databaseUrl);
  }

  const prisma = createTestPrismaClient(databaseUrl);
  await resetTestDatabase(prisma);
  return prisma;
}

export async function migrateTestDatabase(databaseUrl = getTestDatabaseUrl()): Promise<void> {
  const prismaCli = require.resolve("prisma/build/index.js");

  await execFileAsync(process.execPath, [prismaCli, "migrate", "deploy", "--schema", schemaPath], {
    cwd: packageRoot,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl
    },
    maxBuffer: 10 * 1024 * 1024
  });
}

export async function resetTestDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "audit_logs",
      "idempotency_keys",
      "share_links",
      "reviews",
      "preview_steps",
      "screenshot_assets",
      "preview_runs",
      "api_tokens",
      "requirements",
      "project_members",
      "projects",
      "users"
    RESTART IDENTITY CASCADE;
  `);
}
