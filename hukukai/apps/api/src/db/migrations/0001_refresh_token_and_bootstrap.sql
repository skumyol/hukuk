-- 0001: refresh_token table + SECURITY DEFINER bootstrap function
-- SPEC-006 §4: revocable httpOnly refresh tokens
-- SPEC-006 §5: auth bootstrap needs to resolve app_user before tenant context exists

CREATE TABLE IF NOT EXISTS "refresh_token" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenant"("id"),
  "user_id" uuid NOT NULL REFERENCES "app_user"("id"),
  "token_hash" text NOT NULL,
  "session_id" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "revoked_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "refresh_token_hash_idx" ON "refresh_token"("token_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "refresh_token_tenant_user_idx" ON "refresh_token"("tenant_id", "user_id");--> statement-breakpoint

-- SECURITY DEFINER function for auth bootstrap (SPEC-006 §5)
-- Resolves app_user by kratos_id (or email fallback) without requiring tenant context.
-- Owned by the migration (superuser) role; executable by app role.
-- This is the narrow, audited exception to RLS — the only way to resolve
-- tenant_id before SET LOCAL app.current_tenant can be set.
CREATE OR REPLACE FUNCTION resolve_app_user_by_kratos(
  p_kratos_id text,
  p_email text
) RETURNS TABLE(
  id uuid,
  tenant_id uuid,
  email text,
  display_name text,
  is_active boolean,
  kratos_id text
) AS $$
  SELECT id, tenant_id, email, display_name, is_active, kratos_id
  FROM app_user
  WHERE kratos_id = p_kratos_id
     OR (p_kratos_id IS NULL AND email = p_email)
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;--> statement-breakpoint

GRANT EXECUTE ON FUNCTION resolve_app_user_by_kratos(text, text) TO hukukai_app;--> statement-breakpoint

-- SECURITY DEFINER function for refresh token lookup (SPEC-006 §4)
-- Resolves tenant_id + user_id from token hash without requiring RLS context.
-- This is the auth refresh bootstrap — same narrow exception as app_user lookup.
CREATE OR REPLACE FUNCTION resolve_refresh_token(
  p_token_hash text
) RETURNS TABLE(
  tenant_id uuid,
  user_id uuid,
  session_id text,
  expires_at timestamptz,
  revoked_at timestamptz
) AS $$
  SELECT tenant_id, user_id, session_id, expires_at, revoked_at
  FROM refresh_token
  WHERE token_hash = p_token_hash
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;--> statement-breakpoint

GRANT EXECUTE ON FUNCTION resolve_refresh_token(text) TO hukukai_app;--> statement-breakpoint
