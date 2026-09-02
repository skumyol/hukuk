// Schema barrel — re-exports all tables and enums for Drizzle.
// SPEC-001 §6 — all tables organized by domain group.

// AI records (§6.7)
export { aiClaim, aiRun } from "./ai";
// Audit, consent, retention (§6.9)
export {
  auditEvent,
  consentRecord,
  processingBasisRecord,
  processorRegistry,
  retentionPolicy,
} from "./audit";
// Calendar (§6.4)
export { deadline, hearing, interimDecision, task } from "./calendar";
// Custom types
export * from "./custom-types";
// SPEC-013 — Deadline engine
export {
  deadlineOverride,
  legalDeadlineRule,
  legalHolidayCalendar,
} from "./deadlines";
// Documents & citations (§6.6)
export { citationSpan, document, documentChunk, documentVersion } from "./documents";
// Enums
export * from "./enums";
// Finance & ledger (§6.11)
export { ledgerAccount, ledgerEntry } from "./finance";
// Global reference — no RLS (§6.12)
export { courtCatalog, mevzuatCache } from "./global";
// İcra — dormant (§6.10)
export { enforcementFile } from "./icra";
// Identity & tenancy (§6.1)
export { appUser, permissionGrant, refreshToken, roleAssignment, tenant } from "./identity";
// Jobs & UYAP artifacts (§6.8)
export { job, uyapArtifact } from "./jobs";
// Kararlar (SPEC-012 / D18)
export { courtSourceEnum, pinnedPrecedent } from "./kararlar";
// Clients & matters (§6.2)
export { client, matter, matterAssignment } from "./matters";
// Notes (§6.5)
export { note } from "./notes";
// Notifications & calendar (SPEC-009)
export { calendarToken, notification, notificationPref } from "./notifications";
// Parties & court file (§6.3)
export { courtFile, party } from "./parties";
// Privacy notices — KVKK m.10 aydınlatma & açık rıza (launch-blocker L2)
export { noticeKindEnum, privacyNotice } from "./privacy-notice";
// Document templates (SPEC-014)
export { documentTemplate, templateRiskLevelEnum, templateStatusEnum } from "./templates";
