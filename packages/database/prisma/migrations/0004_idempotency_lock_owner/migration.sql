ALTER TABLE "idempotency_keys" ADD COLUMN "locked_by" UUID;
ALTER TABLE "checklist_idempotency_keys" ADD COLUMN "locked_by" UUID;
