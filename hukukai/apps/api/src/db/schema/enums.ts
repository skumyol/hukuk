import { pgEnum } from "drizzle-orm/pg-core";

// SPEC-001 §4 — all enumerated types

export const packageCodeEnum = pgEnum("package_code", ["starter", "growth", "enterprise"]);
export const userRoleEnum = pgEnum("user_role", [
  "admin",
  "avukat",
  "katip",
  "stajyer",
  "muhasebe",
]);
export const clientKindEnum = pgEnum("client_kind", ["person", "organization"]);
export const matterKindEnum = pgEnum("matter_kind", [
  "litigation",
  "advisory",
  "mediation",
  "enforcement",
]);
export const matterStatusEnum = pgEnum("matter_status", ["open", "waiting", "closed", "archived"]);
export const partyRoleEnum = pgEnum("party_role", [
  "davaci",
  "davali",
  "vekil",
  "muvekkil",
  "ucuncu_kisi",
  "tanik",
  "bilirkisi",
]);
export const judicialBranchEnum = pgEnum("judicial_branch", [
  "hukuk",
  "ceza",
  "idare",
  "vergi",
  "icra",
  "anayasa",
  "bolge_adliye",
  "yargitay",
  "danistay",
]);
export const deadlineSourceEnum = pgEnum("deadline_source", [
  "manual",
  "uyap",
  "uets",
  "ai_suggested",
]);
export const deadlineConfirmEnum = pgEnum("deadline_confirm", ["confirmed", "needs_review"]);
export const taskStatusEnum = pgEnum("task_status", [
  "todo",
  "in_progress",
  "blocked",
  "done",
  "cancelled",
]);
export const noteTypeEnum = pgEnum("note_type", ["legal_source", "operational"]);
export const docStatusEnum = pgEnum("doc_status", [
  "uploaded",
  "processing",
  "ready",
  "needs_review",
  "failed",
  "quarantined",
]);
export const docSourceKindEnum = pgEnum("doc_source_kind", ["upload", "uyap", "uets", "generated"]);
export const jobKindEnum = pgEnum("job_kind", [
  "document_process",
  "uyap_portal_assist",
  "uyap_document_send",
  "uyap_query",
  "uyap_kurumsal_ws",
  "uets_ingest",
  "ai_run",
  "transcribe",
  "export",
  "backup",
  "holiday_sync",
  "tenant_export",
  "tenant_shred",
  "retention_sweep",
]);
export const jobStatusEnum = pgEnum("job_status", [
  "draft",
  "queued",
  "awaiting_user",
  "running",
  "succeeded",
  "failed",
  "cancelled",
]);
export const aiDataClassEnum = pgEnum("ai_data_class", ["public", "private"]);
export const aiVerificationEnum = pgEnum("ai_verification", [
  "verified",
  "warning",
  "rejected",
  "unverified",
]);
export const ledgerEntryTypeEnum = pgEnum("ledger_entry_type", [
  "fee",
  "expense",
  "collection",
  "adjustment",
  "reversal",
]);
export const consentScopeEnum = pgEnum("consent_scope", [
  "cloud_ai",
  "cloud_ocr",
  "data_processing",
  "marketing",
]);
export const legalBasisEnum = pgEnum("legal_basis", [
  "explicit_consent",
  "contract",
  "legal_obligation",
  "legitimate_interest",
  "establish_exercise_defense_claims",
  "public_data",
  "other",
]);
export const transferBasisEnum = pgEnum("transfer_basis", [
  "none",
  "explicit_consent",
  "standard_contract",
  "undertaking",
  "bcr",
  "adequacy",
  "other_safeguard",
]);
