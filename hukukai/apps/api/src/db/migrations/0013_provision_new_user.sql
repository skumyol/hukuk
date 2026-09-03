-- Provisioning function: creates a new tenant + app_user + admin role assignment
-- for first-time Kratos identities. SECURITY DEFINER bypasses RLS (auth-bootstrap).
-- Called when a user registers via the web app and no app_user exists yet.

-- Unique constraint on email to prevent race conditions during provisioning
CREATE UNIQUE INDEX IF NOT EXISTS app_user_email_unique ON app_user(lower(email));

CREATE OR REPLACE FUNCTION provision_new_user(
  p_kratos_id text,
  p_email text,
  p_display_name text
) RETURNS TABLE(
  id uuid,
  tenant_id uuid,
  email text,
  display_name text,
  is_active boolean,
  kratos_id text
) AS $$
DECLARE
  v_tenant_id uuid;
  v_user_id uuid;
BEGIN
  -- Check if user already exists (idempotent)
  SELECT app_user.id, app_user.tenant_id INTO v_user_id, v_tenant_id
  FROM app_user
  WHERE app_user.kratos_id = p_kratos_id OR (app_user.kratos_id IS NULL AND app_user.email = p_email)
  LIMIT 1;

  IF v_user_id IS NOT NULL THEN
    RETURN QUERY
    SELECT app_user.id, app_user.tenant_id, app_user.email::text, app_user.display_name, app_user.is_active, app_user.kratos_id
    FROM app_user WHERE app_user.id = v_user_id;
    RETURN;
  END IF;

  -- Create a new tenant for this user
  INSERT INTO tenant (name, data_region, package_code, is_active)
  VALUES (p_display_name || ' - Workspace', 'eu', 'starter', true)
  RETURNING tenant.id INTO v_tenant_id;

  -- Create the app_user linked to Kratos
  INSERT INTO app_user (tenant_id, kratos_id, email, display_name, is_active)
  VALUES (v_tenant_id, p_kratos_id, p_email, p_display_name, true)
  RETURNING app_user.id INTO v_user_id;

  -- Assign admin role
  INSERT INTO role_assignment (tenant_id, user_id, role)
  VALUES (v_tenant_id, v_user_id, 'admin');

  RETURN QUERY
  SELECT app_user.id, app_user.tenant_id, app_user.email::text, app_user.display_name, app_user.is_active, app_user.kratos_id
  FROM app_user WHERE app_user.id = v_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;--> statement-breakpoint

GRANT EXECUTE ON FUNCTION provision_new_user(text, text, text) TO hukukai_app;
