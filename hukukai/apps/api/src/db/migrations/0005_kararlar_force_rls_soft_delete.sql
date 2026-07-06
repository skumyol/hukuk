-- SPEC-012 / D18 — Kararlar fixes: FORCE RLS, soft-delete columns, mevzuat_cache unique constraint

-- 1. FORCE RLS on pinned_precedent (was missing in migration 0004)
ALTER TABLE "pinned_precedent" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS "pinned_precedent_tenant_isolation" ON "pinned_precedent";--> statement-breakpoint
CREATE POLICY "pinned_precedent_tenant_isolation" ON "pinned_precedent"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant', true), '')::uuid);--> statement-breakpoint

-- 2. Add soft-delete + legal-hold columns to pinned_precedent (matching codebase pattern)
ALTER TABLE "pinned_precedent" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pinned_precedent" ADD COLUMN "legal_hold" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "pinned_precedent" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint

-- 3. Unique constraint on mevzuat_cache for proper upsert
CREATE UNIQUE INDEX "mevzuat_cache_title_article_no_idx" ON "mevzuat_cache" ("title", "article_no");--> statement-breakpoint
