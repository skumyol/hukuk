-- SPEC-012 / D18 — Kararlar (İçtihat & Mevzuat)
-- pinned_precedent table: tenant-scoped, RLS-protected

CREATE TYPE "court_source" AS ENUM('yargitay', 'danistay', 'aym', 'emsal', 'uyusmazlik', 'bedesten');--> statement-breakpoint

CREATE TABLE "pinned_precedent" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenant"("id"),
  "matter_id" uuid REFERENCES "matter"("id"),
  "decision_id" text NOT NULL,
  "court" "court_source" NOT NULL,
  "daire" text,
  "date" text,
  "esas_no" text,
  "karar_no" text,
  "snippet" text NOT NULL,
  "source_url" text,
  "pinned_by_user_id" uuid NOT NULL REFERENCES "app_user"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE INDEX "pinned_precedent_tenant_court_idx" ON "pinned_precedent" ("tenant_id", "court");--> statement-breakpoint
CREATE INDEX "pinned_precedent_tenant_matter_idx" ON "pinned_precedent" ("tenant_id", "matter_id");--> statement-breakpoint
CREATE INDEX "pinned_precedent_tenant_decision_idx" ON "pinned_precedent" ("tenant_id", "decision_id");--> statement-breakpoint

-- RLS policy for pinned_precedent (tenant-scoped)
ALTER TABLE "pinned_precedent" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pinned_precedent_tenant_isolation" ON "pinned_precedent"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant', true), '')::uuid);--> statement-breakpoint
