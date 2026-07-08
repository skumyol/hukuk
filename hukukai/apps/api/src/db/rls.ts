export const tenantContextSetting = "app.current_tenant";

export function buildSetTenantSql(tenantId: string): string {
  if (!tenantId) {
    throw new Error("tenantId is required before opening a tenant-scoped transaction");
  }

  return `set local ${tenantContextSetting} = '${tenantId}';`;
}

// List of all tenant-owned tables that must have RLS (SPEC-001 §6.1–§6.11)
export const TENANT_OWNED_TABLES = [
  "app_user",
  "refresh_token",
  "role_assignment",
  "permission_grant",
  "client",
  "matter",
  "matter_assignment",
  "party",
  "court_file",
  "hearing",
  "interim_decision",
  "deadline",
  "task",
  "note",
  "document",
  "document_version",
  "document_chunk",
  "citation_span",
  "ai_run",
  "ai_claim",
  "job",
  "uyap_artifact",
  "audit_event",
  "consent_record",
  "processing_basis_record",
  "processor_registry",
  "retention_policy",
  "enforcement_file",
  "ledger_account",
  "ledger_entry",
  "pinned_precedent",
  "document_template",
  "deadline_override",
  "privacy_notice",
] as const;

// Global tables with NO RLS (SPEC-001 §6.12, SPEC-013 §3.2–§3.3)
export const GLOBAL_TABLES = [
  "court_catalog",
  "mevzuat_cache",
  "legal_deadline_rule",
  "legal_holiday_calendar",
] as const;
