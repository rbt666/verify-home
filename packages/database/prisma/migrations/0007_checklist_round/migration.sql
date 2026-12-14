ALTER TABLE "checklists" ADD COLUMN "round_id" UUID NOT NULL DEFAULT gen_random_uuid();
