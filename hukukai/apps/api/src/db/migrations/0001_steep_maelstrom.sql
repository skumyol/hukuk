DROP INDEX "deadline_tenant_due_idx";--> statement-breakpoint
ALTER TABLE "client" ALTER COLUMN "tckn_enc" SET DATA TYPE bytea USING "tckn_enc"::bytea;--> statement-breakpoint
ALTER TABLE "document" ALTER COLUMN "content_sha256" SET DATA TYPE char(64);--> statement-breakpoint
ALTER TABLE "document_version" ALTER COLUMN "content_sha256" SET DATA TYPE char(64);--> statement-breakpoint
ALTER TABLE "party" ALTER COLUMN "tckn_enc" SET DATA TYPE bytea USING "tckn_enc"::bytea;--> statement-breakpoint
CREATE INDEX "deadline_tenant_due_idx" ON "deadline" USING btree ("tenant_id","due_at") WHERE "deadline"."completed_at" is null and "deadline"."deleted_at" is null;
