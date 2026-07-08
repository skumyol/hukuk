-- RLS policies for all tenant-owned tables (SPEC-001 §5)
-- This file is run after Drizzle migrations to apply RLS.
-- Every tenant-owned table gets: ENABLE + FORCE RLS + tenant_isolation policy.

-- Pattern per table:
--   ALTER TABLE <t> ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE <t> FORCE ROW LEVEL SECURITY;
--   DROP POLICY IF EXISTS <t>_tenant_isolation ON <t>;
--   CREATE POLICY <t>_tenant_isolation ON <t>
--     USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
--     WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.1 Identity & tenancy
ALTER TABLE app_user ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_user FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS app_user_tenant_isolation ON app_user;
CREATE POLICY app_user_tenant_isolation ON app_user
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE refresh_token ENABLE ROW LEVEL SECURITY;
ALTER TABLE refresh_token FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS refresh_token_tenant_isolation ON refresh_token;
CREATE POLICY refresh_token_tenant_isolation ON refresh_token
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE role_assignment ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_assignment FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS role_assignment_tenant_isolation ON role_assignment;
CREATE POLICY role_assignment_tenant_isolation ON role_assignment
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE permission_grant ENABLE ROW LEVEL SECURITY;
ALTER TABLE permission_grant FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS permission_grant_tenant_isolation ON permission_grant;
CREATE POLICY permission_grant_tenant_isolation ON permission_grant
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.2 Clients & matters
ALTER TABLE client ENABLE ROW LEVEL SECURITY;
ALTER TABLE client FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS client_tenant_isolation ON client;
CREATE POLICY client_tenant_isolation ON client
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE matter ENABLE ROW LEVEL SECURITY;
ALTER TABLE matter FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS matter_tenant_isolation ON matter;
CREATE POLICY matter_tenant_isolation ON matter
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE matter_assignment ENABLE ROW LEVEL SECURITY;
ALTER TABLE matter_assignment FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS matter_assignment_tenant_isolation ON matter_assignment;
CREATE POLICY matter_assignment_tenant_isolation ON matter_assignment
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.3 Parties & court file
ALTER TABLE party ENABLE ROW LEVEL SECURITY;
ALTER TABLE party FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS party_tenant_isolation ON party;
CREATE POLICY party_tenant_isolation ON party
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE court_file ENABLE ROW LEVEL SECURITY;
ALTER TABLE court_file FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS court_file_tenant_isolation ON court_file;
CREATE POLICY court_file_tenant_isolation ON court_file
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.4 Calendar
ALTER TABLE hearing ENABLE ROW LEVEL SECURITY;
ALTER TABLE hearing FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hearing_tenant_isolation ON hearing;
CREATE POLICY hearing_tenant_isolation ON hearing
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE interim_decision ENABLE ROW LEVEL SECURITY;
ALTER TABLE interim_decision FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS interim_decision_tenant_isolation ON interim_decision;
CREATE POLICY interim_decision_tenant_isolation ON interim_decision
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE deadline ENABLE ROW LEVEL SECURITY;
ALTER TABLE deadline FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deadline_tenant_isolation ON deadline;
CREATE POLICY deadline_tenant_isolation ON deadline
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE task ENABLE ROW LEVEL SECURITY;
ALTER TABLE task FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_tenant_isolation ON task;
CREATE POLICY task_tenant_isolation ON task
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.5 Notes
ALTER TABLE note ENABLE ROW LEVEL SECURITY;
ALTER TABLE note FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS note_tenant_isolation ON note;
CREATE POLICY note_tenant_isolation ON note
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.6 Documents & citations
ALTER TABLE document ENABLE ROW LEVEL SECURITY;
ALTER TABLE document FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_tenant_isolation ON document;
CREATE POLICY document_tenant_isolation ON document
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE document_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_version FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_version_tenant_isolation ON document_version;
CREATE POLICY document_version_tenant_isolation ON document_version
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE document_chunk ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunk FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_chunk_tenant_isolation ON document_chunk;
CREATE POLICY document_chunk_tenant_isolation ON document_chunk
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE citation_span ENABLE ROW LEVEL SECURITY;
ALTER TABLE citation_span FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS citation_span_tenant_isolation ON citation_span;
CREATE POLICY citation_span_tenant_isolation ON citation_span
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.7 AI records
ALTER TABLE ai_run ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_run FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_run_tenant_isolation ON ai_run;
CREATE POLICY ai_run_tenant_isolation ON ai_run
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE ai_claim ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_claim FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_claim_tenant_isolation ON ai_claim;
CREATE POLICY ai_claim_tenant_isolation ON ai_claim
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.8 Jobs & UYAP artifacts
ALTER TABLE job ENABLE ROW LEVEL SECURITY;
ALTER TABLE job FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS job_tenant_isolation ON job;
CREATE POLICY job_tenant_isolation ON job
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE uyap_artifact ENABLE ROW LEVEL SECURITY;
ALTER TABLE uyap_artifact FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS uyap_artifact_tenant_isolation ON uyap_artifact;
CREATE POLICY uyap_artifact_tenant_isolation ON uyap_artifact
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.9 Audit, consent, retention
ALTER TABLE audit_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_event FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_event_tenant_isolation ON audit_event;
CREATE POLICY audit_event_tenant_isolation ON audit_event
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);
DROP POLICY IF EXISTS audit_event_system_rows ON audit_event;
DROP POLICY IF EXISTS audit_event_system_select ON audit_event;
DROP POLICY IF EXISTS audit_event_system_insert ON audit_event;
CREATE POLICY audit_event_system_select ON audit_event
  FOR SELECT USING (tenant_id IS NULL);
CREATE POLICY audit_event_system_insert ON audit_event
  FOR INSERT
  WITH CHECK (tenant_id IS NULL);

ALTER TABLE consent_record ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_record FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS consent_record_tenant_isolation ON consent_record;
CREATE POLICY consent_record_tenant_isolation ON consent_record
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE processing_basis_record ENABLE ROW LEVEL SECURITY;
ALTER TABLE processing_basis_record FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS processing_basis_record_tenant_isolation ON processing_basis_record;
CREATE POLICY processing_basis_record_tenant_isolation ON processing_basis_record
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- processor_registry: special policy — allows tenant_id IS NULL (global defaults)
-- or tenant_id = current_setting (tenant-specific overrides)
ALTER TABLE processor_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE processor_registry FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS processor_registry_tenant_isolation ON processor_registry;
CREATE POLICY processor_registry_tenant_isolation ON processor_registry
  USING (tenant_id IS NULL OR tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id IS NULL OR tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE retention_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE retention_policy FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS retention_policy_tenant_isolation ON retention_policy;
CREATE POLICY retention_policy_tenant_isolation ON retention_policy
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.10 İcra (dormant)
ALTER TABLE enforcement_file ENABLE ROW LEVEL SECURITY;
ALTER TABLE enforcement_file FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS enforcement_file_tenant_isolation ON enforcement_file;
CREATE POLICY enforcement_file_tenant_isolation ON enforcement_file
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.11 Finance & ledger
ALTER TABLE ledger_account ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_account FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ledger_account_tenant_isolation ON ledger_account;
CREATE POLICY ledger_account_tenant_isolation ON ledger_account
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE ledger_entry ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entry FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ledger_entry_tenant_isolation ON ledger_entry;
CREATE POLICY ledger_entry_tenant_isolation ON ledger_entry
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.12 Notifications & calendar (SPEC-009)
ALTER TABLE notification ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_tenant_isolation ON notification;
CREATE POLICY notification_tenant_isolation ON notification
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE notification_pref ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_pref FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_pref_tenant_isolation ON notification_pref;
CREATE POLICY notification_pref_tenant_isolation ON notification_pref
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE calendar_token ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_token FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS calendar_token_tenant_isolation ON calendar_token;
CREATE POLICY calendar_token_tenant_isolation ON calendar_token
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.14 Pinned precedents (SPEC-012 / D18)
ALTER TABLE pinned_precedent ENABLE ROW LEVEL SECURITY;
ALTER TABLE pinned_precedent FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pinned_precedent_tenant_isolation ON pinned_precedent;
CREATE POLICY pinned_precedent_tenant_isolation ON pinned_precedent
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.15 Deadline override (SPEC-013 §4)
ALTER TABLE deadline_override ENABLE ROW LEVEL SECURITY;
ALTER TABLE deadline_override FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deadline_override_tenant_isolation ON deadline_override;
CREATE POLICY deadline_override_tenant_isolation ON deadline_override
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.13 Global reference tables — NO RLS (court_catalog, mevzuat_cache)
-- These are public reference data with no tenant_id column.

-- §6.16 Document templates (SPEC-014)
-- System templates (tenant_id IS NULL) are readable by all tenants.
-- Tenant templates are scoped to the owning tenant.
-- INSERT/UPDATE only allowed for tenant's own templates (system templates are read-only via RLS).
ALTER TABLE document_template ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_template FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_template_tenant_isolation ON document_template;
CREATE POLICY document_template_tenant_isolation ON document_template
  USING (tenant_id IS NULL OR tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- §6.6 Documents & citations (SPEC-005)
ALTER TABLE document ENABLE ROW LEVEL SECURITY;
ALTER TABLE document FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_tenant_isolation ON document;
CREATE POLICY document_tenant_isolation ON document
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE document_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_version FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_version_tenant_isolation ON document_version;
CREATE POLICY document_version_tenant_isolation ON document_version
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE document_chunk ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunk FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_chunk_tenant_isolation ON document_chunk;
CREATE POLICY document_chunk_tenant_isolation ON document_chunk
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE citation_span ENABLE ROW LEVEL SECURITY;
ALTER TABLE citation_span FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS citation_span_tenant_isolation ON citation_span;
CREATE POLICY citation_span_tenant_isolation ON citation_span
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- Audit event: app role gets INSERT-only (no UPDATE/DELETE)
-- This is enforced via GRANT REVOKE in a separate security migration.
