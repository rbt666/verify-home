CREATE TYPE "checklist_status" AS ENUM ('active', 'archived');
CREATE TYPE "checklist_item_result_status" AS ENUM ('pending', 'passed', 'failed', 'skipped');

CREATE TABLE "checklists" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "requirement_id" UUID NOT NULL,
  "slug" VARCHAR(120) NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "eyebrow" VARCHAR(255),
  "lede" TEXT,
  "tally" JSONB,
  "banner" JSONB,
  "footer" JSONB,
  "status" "checklist_status" NOT NULL DEFAULT 'active',
  "submitted_at" TIMESTAMPTZ(3),
  "submitted_by_user_id" UUID,
  "created_by_token_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "checklists_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "checklists_project_id_slug_key" ON "checklists" ("project_id", "slug");
CREATE INDEX "checklists_requirement_id_idx" ON "checklists" ("requirement_id");

ALTER TABLE "checklists"
  ADD CONSTRAINT "checklists_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "projects" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checklists"
  ADD CONSTRAINT "checklists_requirement_id_fkey"
  FOREIGN KEY ("requirement_id") REFERENCES "requirements" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checklists"
  ADD CONSTRAINT "checklists_submitted_by_user_id_fkey"
  FOREIGN KEY ("submitted_by_user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "checklists"
  ADD CONSTRAINT "checklists_created_by_token_id_fkey"
  FOREIGN KEY ("created_by_token_id") REFERENCES "api_tokens" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "checklist_groups" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "checklist_id" UUID NOT NULL,
  "group_index" INTEGER NOT NULL,
  "key" VARCHAR(32) NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "risk" VARCHAR(16),
  "when_label" VARCHAR(120),
  "note" TEXT,
  "layout" VARCHAR(16) NOT NULL DEFAULT 'card',
  CONSTRAINT "checklist_groups_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "checklist_groups_checklist_id_group_index_key" ON "checklist_groups" ("checklist_id", "group_index");
CREATE UNIQUE INDEX "checklist_groups_checklist_id_key_key" ON "checklist_groups" ("checklist_id", "key");

ALTER TABLE "checklist_groups"
  ADD CONSTRAINT "checklist_groups_checklist_id_fkey"
  FOREIGN KEY ("checklist_id") REFERENCES "checklists" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 供 checklist_items 的复合外键引用，保证条目的 group 与 checklist 指向同一份清单。
ALTER TABLE "checklist_groups"
  ADD CONSTRAINT "checklist_groups_id_checklist_id_key" UNIQUE ("id", "checklist_id");

CREATE TABLE "checklist_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "checklist_id" UUID NOT NULL,
  "group_id" UUID NOT NULL,
  "item_index" INTEGER NOT NULL,
  "key" VARCHAR(64) NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "path" TEXT,
  "fields" JSONB NOT NULL,
  "needs_screenshot" BOOLEAN NOT NULL DEFAULT false,
  "content_hash" VARCHAR(64) NOT NULL,
  CONSTRAINT "checklist_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "checklist_items_group_id_item_index_key" ON "checklist_items" ("group_id", "item_index");
CREATE UNIQUE INDEX "checklist_items_checklist_id_key_key" ON "checklist_items" ("checklist_id", "key");

ALTER TABLE "checklist_items"
  ADD CONSTRAINT "checklist_items_checklist_id_fkey"
  FOREIGN KEY ("checklist_id") REFERENCES "checklists" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checklist_items"
  ADD CONSTRAINT "checklist_items_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "checklist_groups" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checklist_items"
  ADD CONSTRAINT "checklist_items_group_checklist_fkey"
  FOREIGN KEY ("group_id", "checklist_id") REFERENCES "checklist_groups" ("id", "checklist_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "checklist_item_results" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "item_id" UUID NOT NULL,
  "status" "checklist_item_result_status" NOT NULL DEFAULT 'pending',
  "note" TEXT,
  "stale_note" BOOLEAN NOT NULL DEFAULT false,
  "last_edited_by_user_id" UUID,
  "version" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "checklist_item_results_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "checklist_item_results_item_id_key" ON "checklist_item_results" ("item_id");

ALTER TABLE "checklist_item_results"
  ADD CONSTRAINT "checklist_item_results_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "checklist_items" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checklist_item_results"
  ADD CONSTRAINT "checklist_item_results_last_edited_by_user_id_fkey"
  FOREIGN KEY ("last_edited_by_user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "checklist_idempotency_keys" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "key" VARCHAR(160) NOT NULL,
  "request_hash" VARCHAR(128),
  "status" "idempotency_key_status" NOT NULL DEFAULT 'in_progress',
  "response_checklist_id" UUID,
  "response_status_code" INTEGER,
  "response_body" JSONB,
  "locked_until" TIMESTAMPTZ(3),
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "checklist_idempotency_keys_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "checklist_idempotency_keys_project_id_key_key" ON "checklist_idempotency_keys" ("project_id", "key");
CREATE INDEX "checklist_idempotency_keys_expires_at_idx" ON "checklist_idempotency_keys" ("expires_at");

ALTER TABLE "checklist_idempotency_keys"
  ADD CONSTRAINT "checklist_idempotency_keys_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "projects" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checklist_idempotency_keys"
  ADD CONSTRAINT "checklist_idempotency_keys_response_checklist_id_fkey"
  FOREIGN KEY ("response_checklist_id") REFERENCES "checklists" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 验收截图挂在检查项结果下，不属于任何 PreviewRun，因此 run_id 放开为可空。
ALTER TABLE "screenshot_assets" ALTER COLUMN "run_id" DROP NOT NULL;
ALTER TABLE "screenshot_assets" ADD COLUMN "checklist_item_result_id" UUID;

CREATE INDEX "screenshot_assets_checklist_item_result_id_idx" ON "screenshot_assets" ("checklist_item_result_id");

ALTER TABLE "screenshot_assets"
  ADD CONSTRAINT "screenshot_assets_checklist_item_result_id_fkey"
  FOREIGN KEY ("checklist_item_result_id") REFERENCES "checklist_item_results" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 一张截图只能有一个业务归属：要么属于 PreviewRun 的某一步，要么属于验收项结果。
ALTER TABLE "screenshot_assets"
  ADD CONSTRAINT "screenshot_assets_owner_check"
  CHECK (num_nonnulls("run_id", "checklist_item_result_id") = 1);
