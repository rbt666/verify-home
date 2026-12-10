CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "project_member_role" AS ENUM ('owner', 'developer', 'reviewer', 'viewer');
CREATE TYPE "requirement_status" AS ENUM ('active', 'archived');
CREATE TYPE "preview_upload_status" AS ENUM ('created', 'uploading', 'processing', 'ready', 'failed', 'expired', 'deleted');
CREATE TYPE "preview_review_status" AS ENUM ('pending', 'approved', 'rejected', 'needs_changes');
CREATE TYPE "preview_source_type" AS ENUM ('manual', 'playwright', 'cypress', 'app_sdk', 'other');
CREATE TYPE "screenshot_asset_status" AS ENUM ('uploaded', 'verified', 'rejected', 'deleted');
CREATE TYPE "audit_actor_type" AS ENUM ('user', 'api_token', 'system');
CREATE TYPE "idempotency_key_status" AS ENUM ('in_progress', 'succeeded', 'failed');

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" VARCHAR(255) NOT NULL,
  "display_name" VARCHAR(120) NOT NULL,
  "password_hash" VARCHAR(255),
  "avatar_url" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "projects" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slug" VARCHAR(80) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "project_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role" "project_member_role" NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_members_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "requirements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "key" VARCHAR(80) NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "source_url" TEXT,
  "status" "requirement_status" NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "requirements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "preview_runs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "requirement_id" UUID NOT NULL,
  "run_no" INTEGER NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "upload_status" "preview_upload_status" NOT NULL DEFAULT 'created',
  "review_status" "preview_review_status" NOT NULL DEFAULT 'pending',
  "environment" VARCHAR(64),
  "source_type" "preview_source_type" NOT NULL DEFAULT 'other',
  "source_name" VARCHAR(128),
  "branch" VARCHAR(255),
  "commit_sha" VARCHAR(64),
  "build_number" VARCHAR(128),
  "app_version" VARCHAR(128),
  "device_info" JSONB,
  "extra_metadata" JSONB,
  "summary" TEXT,
  "cover_asset_id" UUID,
  "step_count" INTEGER NOT NULL DEFAULT 0,
  "created_by_user_id" UUID,
  "created_by_token_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "preview_runs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "preview_steps" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "run_id" UUID NOT NULL,
  "step_index" INTEGER NOT NULL,
  "client_step_id" VARCHAR(128),
  "title" VARCHAR(255),
  "action" VARCHAR(128),
  "description" TEXT,
  "page_name" VARCHAR(255),
  "page_url" TEXT,
  "screenshot_asset_id" UUID,
  "captured_at" TIMESTAMPTZ(3),
  "duration_ms" INTEGER,
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "preview_steps_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "screenshot_assets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "run_id" UUID NOT NULL,
  "step_id" UUID,
  "storage_bucket" VARCHAR(255) NOT NULL,
  "storage_key" TEXT NOT NULL,
  "original_filename" VARCHAR(255),
  "content_type" VARCHAR(120) NOT NULL,
  "byte_size" BIGINT NOT NULL,
  "width" INTEGER,
  "height" INTEGER,
  "sha256" VARCHAR(64) NOT NULL,
  "status" "screenshot_asset_status" NOT NULL DEFAULT 'uploaded',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "screenshot_assets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "reviews" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "run_id" UUID NOT NULL,
  "reviewer_user_id" UUID NOT NULL,
  "status" "preview_review_status" NOT NULL,
  "comment" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "api_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "token_prefix" VARCHAR(32) NOT NULL,
  "token_hash" VARCHAR(255) NOT NULL,
  "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "last_used_at" TIMESTAMPTZ(3),
  "expires_at" TIMESTAMPTZ(3),
  "revoked_at" TIMESTAMPTZ(3),
  "created_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "api_tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "share_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "run_id" UUID NOT NULL,
  "token_hash" VARCHAR(255) NOT NULL,
  "created_by_user_id" UUID,
  "expires_at" TIMESTAMPTZ(3),
  "revoked_at" TIMESTAMPTZ(3),
  "last_used_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "share_links_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID,
  "actor_type" "audit_actor_type" NOT NULL,
  "actor_user_id" UUID,
  "actor_token_id" UUID,
  "action" VARCHAR(128) NOT NULL,
  "resource_type" VARCHAR(80) NOT NULL,
  "resource_id" VARCHAR(120),
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "idempotency_keys" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "key" VARCHAR(160) NOT NULL,
  "request_hash" VARCHAR(128),
  "status" "idempotency_key_status" NOT NULL DEFAULT 'in_progress',
  "response_run_id" UUID,
  "response_status_code" INTEGER,
  "response_body" JSONB,
  "locked_until" TIMESTAMPTZ(3),
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "projects_slug_key" ON "projects"("slug");
CREATE UNIQUE INDEX "project_members_project_id_user_id_key" ON "project_members"("project_id", "user_id");
CREATE INDEX "project_members_user_id_idx" ON "project_members"("user_id");
CREATE UNIQUE INDEX "requirements_project_id_key_key" ON "requirements"("project_id", "key");
CREATE INDEX "requirements_project_id_status_idx" ON "requirements"("project_id", "status");
CREATE UNIQUE INDEX "preview_runs_requirement_id_run_no_key" ON "preview_runs"("requirement_id", "run_no");
CREATE INDEX "preview_runs_project_requirement_created_at_idx" ON "preview_runs"("project_id", "requirement_id", "created_at");
CREATE INDEX "preview_runs_project_review_status_created_at_idx" ON "preview_runs"("project_id", "review_status", "created_at");
CREATE INDEX "preview_runs_created_by_user_id_idx" ON "preview_runs"("created_by_user_id");
CREATE INDEX "preview_runs_created_by_token_id_idx" ON "preview_runs"("created_by_token_id");
CREATE UNIQUE INDEX "preview_steps_run_id_step_index_key" ON "preview_steps"("run_id", "step_index");
CREATE INDEX "preview_steps_screenshot_asset_id_idx" ON "preview_steps"("screenshot_asset_id");
CREATE UNIQUE INDEX "screenshot_assets_storage_bucket_storage_key_key" ON "screenshot_assets"("storage_bucket", "storage_key");
CREATE INDEX "screenshot_assets_run_id_idx" ON "screenshot_assets"("run_id");
CREATE INDEX "screenshot_assets_project_id_idx" ON "screenshot_assets"("project_id");
CREATE INDEX "screenshot_assets_step_id_idx" ON "screenshot_assets"("step_id");
CREATE INDEX "reviews_run_id_created_at_idx" ON "reviews"("run_id", "created_at");
CREATE INDEX "reviews_reviewer_user_id_idx" ON "reviews"("reviewer_user_id");
CREATE UNIQUE INDEX "api_tokens_token_hash_key" ON "api_tokens"("token_hash");
CREATE INDEX "api_tokens_project_id_token_prefix_idx" ON "api_tokens"("project_id", "token_prefix");
CREATE INDEX "api_tokens_created_by_user_id_idx" ON "api_tokens"("created_by_user_id");
CREATE UNIQUE INDEX "share_links_token_hash_key" ON "share_links"("token_hash");
CREATE INDEX "share_links_project_id_created_at_idx" ON "share_links"("project_id", "created_at");
CREATE INDEX "share_links_run_id_idx" ON "share_links"("run_id");
CREATE INDEX "audit_logs_project_id_created_at_idx" ON "audit_logs"("project_id", "created_at");
CREATE INDEX "audit_logs_actor_user_id_created_at_idx" ON "audit_logs"("actor_user_id", "created_at");
CREATE INDEX "audit_logs_actor_token_id_created_at_idx" ON "audit_logs"("actor_token_id", "created_at");
CREATE INDEX "audit_logs_resource_type_resource_id_idx" ON "audit_logs"("resource_type", "resource_id");
CREATE UNIQUE INDEX "idempotency_keys_project_id_key_key" ON "idempotency_keys"("project_id", "key");
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");
CREATE INDEX "idempotency_keys_response_run_id_idx" ON "idempotency_keys"("response_run_id");

ALTER TABLE "project_members"
  ADD CONSTRAINT "project_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "project_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "requirements"
  ADD CONSTRAINT "requirements_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "preview_runs"
  ADD CONSTRAINT "preview_runs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "preview_runs_requirement_id_fkey" FOREIGN KEY ("requirement_id") REFERENCES "requirements"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "preview_runs_cover_asset_id_fkey" FOREIGN KEY ("cover_asset_id") REFERENCES "screenshot_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "preview_runs_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "preview_steps"
  ADD CONSTRAINT "preview_steps_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "preview_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "preview_steps_screenshot_asset_id_fkey" FOREIGN KEY ("screenshot_asset_id") REFERENCES "screenshot_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "screenshot_assets"
  ADD CONSTRAINT "screenshot_assets_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "screenshot_assets_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "preview_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "screenshot_assets_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "preview_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "reviews"
  ADD CONSTRAINT "reviews_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "preview_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "reviews_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "api_tokens"
  ADD CONSTRAINT "api_tokens_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "api_tokens_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "preview_runs"
  ADD CONSTRAINT "preview_runs_created_by_token_id_fkey" FOREIGN KEY ("created_by_token_id") REFERENCES "api_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "share_links"
  ADD CONSTRAINT "share_links_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "share_links_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "preview_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "share_links_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "audit_logs"
  ADD CONSTRAINT "audit_logs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "audit_logs_actor_token_id_fkey" FOREIGN KEY ("actor_token_id") REFERENCES "api_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "idempotency_keys"
  ADD CONSTRAINT "idempotency_keys_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "idempotency_keys_response_run_id_fkey" FOREIGN KEY ("response_run_id") REFERENCES "preview_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
