import * as schemas from "./schemas";

// Permission scopes — mirrors apps/api/src/modules/identity/rbac.ts
// Kept here so contracts don't depend on the API app.
export type PermissionScope =
  | "client:read"
  | "client:write"
  | "client:delete"
  | "matter:read"
  | "matter:write"
  | "matter:delete"
  | "deadline:confirm"
  | "task:read"
  | "task:write"
  | "note:read"
  | "note:write"
  | "uyap_job:confirm"
  | "helper:read"
  | "helper:write"
  | "finance:read"
  | "finance:write"
  | "notification:read"
  | "notification:write"
  | "document:read"
  | "document:write"
  | "document:export"
  | "kararlar:read"
  | "kararlar:write"
  | "ai:read"
  | "ai:write"
  | "templates:read"
  | "templates:write"
  | "user:manage"
  | "admin:*";

// SPEC-002 §9.1 — Contract-parity: every method in packages/contracts has a handler with matching input/output schemas.
// This registry is the single source of truth for the RPC surface. The API dispatcher and the parity test both import it.

export type RouteContract = {
  method: string;
  httpMethod: "GET" | "POST";
  pattern: RegExp;
  permission?: PermissionScope;
  requestSchema?: unknown;
  public?: boolean;
};

export const routeRegistry: RouteContract[] = [
  // Health (public, no auth)
  { method: "health.ping", httpMethod: "GET", pattern: /^\/api\/health\.ping$/, public: true },
  { method: "health.check", httpMethod: "GET", pattern: /^\/api\/health\.check$/, public: true },
  // JWKS (public)
  { method: "jwks", httpMethod: "GET", pattern: /^\/\.well-known\/jwks\.json$/, public: true },
  // Auth
  {
    method: "auth.login",
    httpMethod: "POST",
    pattern: /^\/api\/auth\.login$/,
    requestSchema: schemas.loginRequestSchema,
    public: true,
  },
  {
    method: "auth.refresh",
    httpMethod: "POST",
    pattern: /^\/api\/auth\.refresh$/,
    requestSchema: schemas.refreshRequestSchema,
    public: true,
  },
  {
    method: "auth.logout",
    httpMethod: "POST",
    pattern: /^\/api\/auth\.logout$/,
    requestSchema: schemas.logoutRequestSchema,
    public: true,
  },
  // Session
  {
    method: "session.me",
    httpMethod: "GET",
    pattern: /^\/api\/session\.me$/,
  },
  // Dashboard
  {
    method: "dashboard.summary",
    httpMethod: "GET",
    pattern: /^\/api\/dashboard\.summary$/,
    permission: "matter:read",
  },
  {
    method: "reports.overview",
    httpMethod: "GET",
    pattern: /^\/api\/reports\.overview$/,
    permission: "admin:*",
  },
  {
    method: "reports.deadline_risk",
    httpMethod: "GET",
    pattern: /^\/api\/reports\.deadline_risk$/,
    permission: "matter:read",
  },
  {
    method: "reports.staff_workload",
    httpMethod: "GET",
    pattern: /^\/api\/reports\.staff_workload$/,
    permission: "admin:*",
  },
  {
    method: "reports.client_portfolio",
    httpMethod: "GET",
    pattern: /^\/api\/reports\.client_portfolio$/,
    permission: "matter:read",
  },
  // Clients
  {
    method: "client.create",
    httpMethod: "POST",
    pattern: /^\/api\/client\.create$/,
    permission: "client:write",
    requestSchema: schemas.clientCreateRequestSchema,
  },
  {
    method: "client.list",
    httpMethod: "GET",
    pattern: /^\/api\/client\.list$/,
    permission: "client:read",
    requestSchema: schemas.clientListRequestSchema,
  },
  {
    method: "client.get",
    httpMethod: "GET",
    pattern: /^\/api\/client\.get$/,
    permission: "client:read",
  },
  {
    method: "client.update",
    httpMethod: "POST",
    pattern: /^\/api\/client\.update$/,
    permission: "client:write",
    requestSchema: schemas.clientUpdateRequestSchema,
  },
  {
    method: "client.archive",
    httpMethod: "POST",
    pattern: /^\/api\/client\.archive$/,
    permission: "client:delete",
  },
  // Matters
  {
    method: "matter.create",
    httpMethod: "POST",
    pattern: /^\/api\/matter\.create$/,
    permission: "matter:write",
    requestSchema: schemas.matterCreateRequestSchema,
  },
  {
    method: "matter.list",
    httpMethod: "GET",
    pattern: /^\/api\/matter\.list$/,
    permission: "matter:read",
    requestSchema: schemas.matterListRequestSchema,
  },
  {
    method: "matter.get",
    httpMethod: "GET",
    pattern: /^\/api\/matter\.get$/,
    permission: "matter:read",
  },
  {
    method: "matter.update",
    httpMethod: "POST",
    pattern: /^\/api\/matter\.update$/,
    permission: "matter:write",
    requestSchema: schemas.matterUpdateRequestSchema,
  },
  {
    method: "matter.remove",
    httpMethod: "POST",
    pattern: /^\/api\/matter\.remove$/,
    permission: "matter:delete",
  },
  {
    method: "matter.assign",
    httpMethod: "POST",
    pattern: /^\/api\/matter\.assign$/,
    permission: "matter:write",
    requestSchema: schemas.matterAssignRequestSchema,
  },
  // Parties
  {
    method: "party.add",
    httpMethod: "POST",
    pattern: /^\/api\/party\.add$/,
    permission: "matter:write",
    requestSchema: schemas.partyAddRequestSchema,
  },
  {
    method: "party.list",
    httpMethod: "GET",
    pattern: /^\/api\/party\.list$/,
    permission: "matter:read",
    requestSchema: schemas.partyListRequestSchema,
  },
  {
    method: "party.remove",
    httpMethod: "POST",
    pattern: /^\/api\/party\.remove$/,
    permission: "matter:write",
  },
  {
    method: "party.update",
    httpMethod: "POST",
    pattern: /^\/api\/party\.update$/,
    permission: "matter:write",
    requestSchema: schemas.partyUpdateRequestSchema,
  },
  // Court files
  {
    method: "courtFile.add",
    httpMethod: "POST",
    pattern: /^\/api\/courtFile\.add$/,
    permission: "matter:write",
    requestSchema: schemas.courtFileAddRequestSchema,
  },
  {
    method: "courtFile.list",
    httpMethod: "GET",
    pattern: /^\/api\/courtFile\.list$/,
    permission: "matter:read",
    requestSchema: schemas.courtFileListRequestSchema,
  },
  {
    method: "courtFile.remove",
    httpMethod: "POST",
    pattern: /^\/api\/courtFile\.remove$/,
    permission: "matter:write",
  },
  {
    method: "courtFile.update",
    httpMethod: "POST",
    pattern: /^\/api\/courtFile\.update$/,
    permission: "matter:write",
    requestSchema: schemas.courtFileUpdateRequestSchema,
  },
  // Hearings
  {
    method: "hearing.add",
    httpMethod: "POST",
    pattern: /^\/api\/hearing\.add$/,
    permission: "matter:write",
    requestSchema: schemas.hearingAddRequestSchema,
  },
  {
    method: "hearing.list",
    httpMethod: "GET",
    pattern: /^\/api\/hearing\.list$/,
    permission: "matter:read",
    requestSchema: schemas.hearingListRequestSchema,
  },
  {
    method: "hearing.update",
    httpMethod: "POST",
    pattern: /^\/api\/hearing\.update$/,
    permission: "matter:write",
    requestSchema: schemas.hearingUpdateRequestSchema,
  },
  {
    method: "hearing.remove",
    httpMethod: "POST",
    pattern: /^\/api\/hearing\.remove$/,
    permission: "matter:write",
  },
  {
    method: "interimDecision.add",
    httpMethod: "POST",
    pattern: /^\/api\/interimDecision\.add$/,
    permission: "matter:write",
    requestSchema: schemas.interimDecisionAddRequestSchema,
  },
  // Deadlines
  {
    method: "deadline.add",
    httpMethod: "POST",
    pattern: /^\/api\/deadline\.add$/,
    permission: "matter:write",
    requestSchema: schemas.deadlineAddRequestSchema,
  },
  {
    method: "deadline.list",
    httpMethod: "GET",
    pattern: /^\/api\/deadline\.list$/,
    permission: "matter:read",
    requestSchema: schemas.deadlineListRequestSchema,
  },
  {
    method: "deadline.update",
    httpMethod: "POST",
    pattern: /^\/api\/deadline\.update$/,
    permission: "matter:write",
    requestSchema: schemas.deadlineUpdateRequestSchema,
  },
  {
    method: "deadline.remove",
    httpMethod: "POST",
    pattern: /^\/api\/deadline\.remove$/,
    permission: "matter:write",
  },
  {
    method: "deadline.confirm",
    httpMethod: "POST",
    pattern: /^\/api\/deadline\.confirm$/,
    permission: "deadline:confirm",
    requestSchema: schemas.deadlineConfirmRequestSchema,
  },
  {
    method: "deadline.complete",
    httpMethod: "POST",
    pattern: /^\/api\/deadline\.complete$/,
    permission: "matter:write",
    requestSchema: schemas.deadlineCompleteRequestSchema,
  },
  // SPEC-013 — Deadline engine
  {
    method: "deadline.compute",
    httpMethod: "POST",
    pattern: /^\/api\/deadline\.compute$/,
    permission: "matter:read",
    requestSchema: schemas.deadlineComputeRequestSchema,
  },
  {
    method: "deadline.createFromComputation",
    httpMethod: "POST",
    pattern: /^\/api\/deadline\.createFromComputation$/,
    permission: "matter:write",
    requestSchema: schemas.deadlineCreateFromComputationRequestSchema,
  },
  {
    method: "deadline.override",
    httpMethod: "POST",
    pattern: /^\/api\/deadline\.override$/,
    permission: "deadline:confirm",
    requestSchema: schemas.deadlineOverrideRequestSchema,
  },
  {
    method: "legalRule.list",
    httpMethod: "GET",
    pattern: /^\/api\/legalRule\.list$/,
    permission: "matter:read",
    requestSchema: schemas.legalRuleListRequestSchema,
  },
  {
    method: "holiday.list",
    httpMethod: "GET",
    pattern: /^\/api\/holiday\.list$/,
    permission: "matter:read",
    requestSchema: schemas.holidayListRequestSchema,
  },
  {
    method: "holiday.sync",
    httpMethod: "POST",
    pattern: /^\/api\/holiday\.sync$/,
    permission: "admin:*",
  },
  // Tasks
  {
    method: "task.create",
    httpMethod: "POST",
    pattern: /^\/api\/task\.create$/,
    permission: "task:write",
    requestSchema: schemas.taskCreateRequestSchema,
  },
  {
    method: "task.list",
    httpMethod: "GET",
    pattern: /^\/api\/task\.list$/,
    permission: "task:read",
    requestSchema: schemas.taskListRequestSchema,
  },
  {
    method: "task.update",
    httpMethod: "POST",
    pattern: /^\/api\/task\.update$/,
    permission: "task:write",
    requestSchema: schemas.taskUpdateRequestSchema,
  },
  {
    method: "task.remove",
    httpMethod: "POST",
    pattern: /^\/api\/task\.remove$/,
    permission: "task:write",
  },
  // Notes
  {
    method: "note.add",
    httpMethod: "POST",
    pattern: /^\/api\/note\.add$/,
    permission: "matter:write",
    requestSchema: schemas.noteAddRequestSchema,
  },
  {
    method: "note.list",
    httpMethod: "GET",
    pattern: /^\/api\/note\.list$/,
    permission: "matter:read",
    requestSchema: schemas.noteListRequestSchema,
  },
  // Finance / ledger
  {
    method: "ledger.account.create",
    httpMethod: "POST",
    pattern: /^\/api\/ledger\.account\.create$/,
    permission: "finance:write",
    requestSchema: schemas.ledgerAccountCreateRequestSchema,
  },
  {
    method: "ledger.account.list",
    httpMethod: "GET",
    pattern: /^\/api\/ledger\.account\.list$/,
    permission: "finance:read",
    requestSchema: schemas.ledgerAccountListRequestSchema,
  },
  {
    method: "ledger.entry.add",
    httpMethod: "POST",
    pattern: /^\/api\/ledger\.entry\.add$/,
    permission: "finance:write",
    requestSchema: schemas.ledgerEntryAddRequestSchema,
  },
  {
    method: "ledger.entry.list",
    httpMethod: "GET",
    pattern: /^\/api\/ledger\.entry\.list$/,
    permission: "finance:read",
    requestSchema: schemas.ledgerEntryListRequestSchema,
  },
  {
    method: "ledger.balance",
    httpMethod: "GET",
    pattern: /^\/api\/ledger\.balance$/,
    permission: "finance:read",
  },
  // Notifications
  {
    method: "notification.list",
    httpMethod: "GET",
    pattern: /^\/api\/notification\.list$/,
    permission: "notification:read",
    requestSchema: schemas.notificationListRequestSchema,
  },
  {
    method: "notification.markRead",
    httpMethod: "POST",
    pattern: /^\/api\/notification\.markRead$/,
    permission: "notification:write",
    requestSchema: schemas.notificationMarkReadRequestSchema,
  },
  {
    method: "notification.pref.get",
    httpMethod: "GET",
    pattern: /^\/api\/notification\.pref\.get$/,
    permission: "notification:read",
    requestSchema: schemas.notificationPrefGetRequestSchema,
  },
  {
    method: "notification.pref.update",
    httpMethod: "POST",
    pattern: /^\/api\/notification\.pref\.update$/,
    permission: "notification:write",
    requestSchema: schemas.notificationPrefUpdateRequestSchema,
  },
  {
    method: "calendar.token.create",
    httpMethod: "POST",
    pattern: /^\/api\/calendar\.token\.create$/,
    permission: "notification:read",
  },
  {
    method: "calendar.token.revoke",
    httpMethod: "POST",
    pattern: /^\/api\/calendar\.token\.revoke$/,
    permission: "notification:write",
    requestSchema: schemas.calendarTokenRevokeRequestSchema,
  },
  // Jobs (SPEC-008)
  {
    method: "job.list",
    httpMethod: "GET",
    pattern: /^\/api\/job\.list$/,
    permission: "matter:read",
    requestSchema: schemas.jobListRequestSchema,
  },
  {
    method: "job.get",
    httpMethod: "GET",
    pattern: /^\/api\/job\.get$/,
    permission: "matter:read",
  },
  {
    method: "job.cancel",
    httpMethod: "POST",
    pattern: /^\/api\/job\.cancel$/,
    permission: "matter:write",
    requestSchema: schemas.jobCancelRequestSchema,
  },
  {
    method: "job.confirm",
    httpMethod: "POST",
    pattern: /^\/api\/job\.confirm$/,
    permission: "matter:write",
    requestSchema: schemas.jobConfirmRequestSchema,
  },
  // Tenant onboarding / data import (SPEC-011)
  {
    method: "import.preview",
    httpMethod: "POST",
    pattern: /^\/api\/import\.preview$/,
    permission: "client:write",
    requestSchema: schemas.importPreviewRequestSchema,
  },
  {
    method: "import.commit",
    httpMethod: "POST",
    pattern: /^\/api\/import\.commit$/,
    permission: "client:write",
    requestSchema: schemas.importCommitRequestSchema,
  },
  {
    method: "import.profile.save",
    httpMethod: "POST",
    pattern: /^\/api\/import\.profile\.save$/,
    permission: "client:write",
    requestSchema: schemas.importProfileSaveRequestSchema,
  },
  {
    method: "import.profile.list",
    httpMethod: "GET",
    pattern: /^\/api\/import\.profile\.list$/,
    permission: "client:read",
    requestSchema: schemas.importProfileListRequestSchema,
  },
  // Document ingestion pipeline (SPEC-005)
  {
    method: "document.requestUpload",
    httpMethod: "POST",
    pattern: /^\/api\/document\.requestUpload$/,
    permission: "matter:write",
    requestSchema: schemas.documentRequestUploadSchema,
  },
  {
    method: "document.commitUpload",
    httpMethod: "POST",
    pattern: /^\/api\/document\.commitUpload$/,
    permission: "matter:write",
    requestSchema: schemas.documentCommitUploadSchema,
  },
  {
    method: "document.applyCorrection",
    httpMethod: "POST",
    pattern: /^\/api\/document\.applyCorrection$/,
    permission: "matter:write",
    requestSchema: schemas.documentApplyCorrectionSchema,
  },
  {
    method: "document.reprocess",
    httpMethod: "POST",
    pattern: /^\/api\/document\.reprocess$/,
    permission: "matter:write",
    requestSchema: schemas.documentReprocessSchema,
  },
  {
    method: "document.list",
    httpMethod: "GET",
    pattern: /^\/api\/document\.list$/,
    permission: "matter:read",
    requestSchema: schemas.documentListRequestSchema,
  },
  {
    method: "document.get",
    httpMethod: "GET",
    pattern: /^\/api\/document\.get$/,
    permission: "matter:read",
  },
  // SPEC-010 Part A — Document viewer
  {
    method: "document.presignDownload",
    httpMethod: "POST",
    pattern: /^\/api\/document\.presignDownload$/,
    permission: "matter:read",
    requestSchema: schemas.documentPresignDownloadSchema,
  },
  {
    method: "citation.list",
    httpMethod: "GET",
    pattern: /^\/api\/citation\.list$/,
    permission: "matter:read",
    requestSchema: schemas.citationListRequestSchema,
  },
  // SPEC-011 §5 — Batch document import
  {
    method: "document.batchImport",
    httpMethod: "POST",
    pattern: /^\/api\/document\.batchImport$/,
    permission: "matter:write",
    requestSchema: schemas.batchDocumentImportSchema,
  },
  {
    method: "document.batchCommit",
    httpMethod: "POST",
    pattern: /^\/api\/document\.batchCommit$/,
    permission: "matter:write",
    requestSchema: schemas.batchDocumentCommitSchema,
  },
  // SPEC-012 / D18 — Kararlar (İçtihat & Mevzuat)
  {
    method: "kararlar.search",
    httpMethod: "POST",
    pattern: /^\/api\/kararlar\.search$/,
    permission: "kararlar:read",
    requestSchema: schemas.kararlarSearchRequestSchema,
  },
  {
    method: "kararlar.getDecision",
    httpMethod: "POST",
    pattern: /^\/api\/kararlar\.getDecision$/,
    permission: "kararlar:read",
    requestSchema: schemas.kararlarGetDecisionRequestSchema,
  },
  {
    method: "kararlar.searchMevzuat",
    httpMethod: "POST",
    pattern: /^\/api\/kararlar\.searchMevzuat$/,
    permission: "kararlar:read",
    requestSchema: schemas.kararlarSearchMevzuatRequestSchema,
  },
  {
    method: "kararlar.pinPrecedent",
    httpMethod: "POST",
    pattern: /^\/api\/kararlar\.pinPrecedent$/,
    permission: "kararlar:write",
    requestSchema: schemas.kararlarPinPrecedentRequestSchema,
  },
  {
    method: "kararlar.listPinned",
    httpMethod: "GET",
    pattern: /^\/api\/kararlar\.listPinned$/,
    permission: "kararlar:read",
    requestSchema: schemas.kararlarListPinnedRequestSchema,
  },
  {
    method: "kararlar.unpinPrecedent",
    httpMethod: "POST",
    pattern: /^\/api\/kararlar\.unpinPrecedent$/,
    permission: "kararlar:write",
    requestSchema: schemas.kararlarUnpinPrecedentRequestSchema,
  },
  // SPEC-004 — AI Workspace
  {
    method: "ai.ask",
    httpMethod: "POST",
    pattern: /^\/api\/ai\.ask$/,
    permission: "ai:write",
    requestSchema: schemas.aiAskRequestSchema,
  },
  {
    method: "ai.ask.stream",
    httpMethod: "POST",
    pattern: /^\/api\/ai\.ask\.stream$/,
    permission: "ai:write",
    requestSchema: schemas.aiAskRequestSchema,
  },
  {
    method: "ai.run.list",
    httpMethod: "GET",
    pattern: /^\/api\/ai\.run\.list$/,
    permission: "ai:read",
    requestSchema: schemas.aiRunListRequestSchema,
  },
  {
    method: "ai.run.get",
    httpMethod: "GET",
    pattern: /^\/api\/ai\.run\.get$/,
    permission: "ai:read",
    requestSchema: schemas.aiRunGetRequestSchema,
  },
  // SPEC-004 §6c — Masking preview (pre-flight before LLM call)
  {
    method: "ai.mask.preview",
    httpMethod: "POST",
    pattern: /^\/api\/ai\.mask\.preview$/,
    permission: "ai:write",
    requestSchema: schemas.aiMaskPreviewRequestSchema,
  },
  // SPEC-014 §10 — Template CRUD
  {
    method: "template.list",
    httpMethod: "GET",
    pattern: /^\/api\/template\.list$/,
    permission: "templates:read",
    requestSchema: schemas.templateListRequestSchema,
  },
  {
    method: "template.get",
    httpMethod: "GET",
    pattern: /^\/api\/template\.get$/,
    permission: "templates:read",
    requestSchema: schemas.templateGetRequestSchema,
  },
  {
    method: "template.create",
    httpMethod: "POST",
    pattern: /^\/api\/template\.create$/,
    permission: "templates:write",
    requestSchema: schemas.templateCreateRequestSchema,
  },
  {
    method: "template.update",
    httpMethod: "POST",
    pattern: /^\/api\/template\.update$/,
    permission: "templates:write",
    requestSchema: schemas.templateUpdateRequestSchema,
  },
  {
    method: "template.clone",
    httpMethod: "POST",
    pattern: /^\/api\/template\.clone$/,
    permission: "templates:write",
    requestSchema: schemas.templateCloneRequestSchema,
  },
  {
    method: "template.render",
    httpMethod: "POST",
    pattern: /^\/api\/template\.render$/,
    permission: "templates:read",
    requestSchema: schemas.templateRenderRequestSchema,
  },
  {
    method: "template.export",
    httpMethod: "POST",
    pattern: /^\/api\/template\.export$/,
    permission: "templates:read",
    requestSchema: schemas.templateExportRequestSchema,
  },
  // SPEC-003 — Helper bridge & UYAP
  {
    method: "helper.pairingToken",
    httpMethod: "POST",
    pattern: /^\/api\/helper\.pairingToken$/,
    permission: "helper:write",
  },
  {
    method: "helper.pairingVerify",
    httpMethod: "POST",
    pattern: /^\/api\/helper\.pairingVerify$/,
    requestSchema: schemas.pairingVerifyRequestSchema,
    public: true,
  },
  {
    method: "helper.sessionRegister",
    httpMethod: "POST",
    pattern: /^\/api\/helper\.sessionRegister$/,
    requestSchema: schemas.helperSessionRegisterRequestSchema,
    public: true,
  },
  {
    method: "helper.jobEvent",
    httpMethod: "POST",
    pattern: /^\/api\/helper\.jobEvent$/,
    requestSchema: schemas.helperJobEventRequestSchema,
    public: true,
  },
  {
    method: "uyap.job.create",
    httpMethod: "POST",
    pattern: /^\/api\/uyap\.job\.create$/,
    permission: "matter:write",
    requestSchema: schemas.uyapJobCreateRequestSchema,
  },
  {
    method: "uyap.job.list",
    httpMethod: "GET",
    pattern: /^\/api\/uyap\.job\.list$/,
    permission: "matter:read",
    requestSchema: schemas.uyapJobListRequestSchema,
  },
  {
    method: "uyap.artifact.promote",
    httpMethod: "POST",
    pattern: /^\/api\/uyap\.artifact\.promote$/,
    permission: "document:write",
    requestSchema: schemas.uyapArtifactPromoteRequestSchema,
  },
  {
    method: "uyap.sync.submit",
    httpMethod: "POST",
    pattern: /^\/api\/uyap\.sync\.submit$/,
    permission: "matter:write",
    requestSchema: schemas.uyapSyncReviewRequestSchema,
  },
  {
    method: "uyap.sync.list",
    httpMethod: "GET",
    pattern: /^\/api\/uyap\.sync\.list$/,
    permission: "matter:read",
    requestSchema: schemas.uyapSyncReviewListRequestSchema,
  },
  {
    method: "uyap.sync.approve",
    httpMethod: "POST",
    pattern: /^\/api\/uyap\.sync\.approve$/,
    permission: "matter:write",
    requestSchema: schemas.uyapSyncReviewResolveRequestSchema,
  },
  {
    method: "uyap.sync.reject",
    httpMethod: "POST",
    pattern: /^\/api\/uyap\.sync\.reject$/,
    permission: "matter:write",
    requestSchema: schemas.uyapSyncReviewResolveRequestSchema,
  },
  {
    method: "uets.ingest",
    httpMethod: "POST",
    pattern: /^\/api\/uets\.ingest$/,
    requestSchema: schemas.uetsIngestRequestSchema,
    public: true,
  },
  // SPEC-007 §5 — Backup status (admin-only)
  {
    method: "backup.status",
    httpMethod: "GET",
    pattern: /^\/api\/backup\.status$/,
    permission: "admin:*",
  },
  // KVKK compliance — tenant export/shred (admin-only)
  {
    method: "tenant.export",
    httpMethod: "POST",
    pattern: /^\/api\/tenant\.export$/,
    permission: "admin:*",
  },
  {
    method: "tenant.shred",
    httpMethod: "POST",
    pattern: /^\/api\/tenant\.shred$/,
    permission: "admin:*",
    requestSchema: schemas.tenantShredRequestSchema,
  },
  // KVKK compliance — retention policy CRUD (admin-only)
  {
    method: "retention.policy.list",
    httpMethod: "GET",
    pattern: /^\/api\/retention\.policy\.list$/,
    permission: "admin:*",
  },
  {
    method: "retention.policy.create",
    httpMethod: "POST",
    pattern: /^\/api\/retention\.policy\.create$/,
    permission: "admin:*",
    requestSchema: schemas.retentionPolicyCreateRequestSchema,
  },
  {
    method: "retention.policy.update",
    httpMethod: "POST",
    pattern: /^\/api\/retention\.policy\.update$/,
    permission: "admin:*",
    requestSchema: schemas.retentionPolicyUpdateRequestSchema,
  },
  {
    method: "retention.policy.delete",
    httpMethod: "POST",
    pattern: /^\/api\/retention\.policy\.delete$/,
    permission: "admin:*",
    requestSchema: schemas.retentionPolicyDeleteRequestSchema,
  },
  {
    method: "retention.run",
    httpMethod: "POST",
    pattern: /^\/api\/retention\.run$/,
    permission: "admin:*",
  },
  // KVKK m.10 — Privacy notices (aydınlatma & açık rıza) (launch-blocker L2)
  {
    method: "privacy_notice.get",
    httpMethod: "GET",
    pattern: /^\/api\/privacy_notice\.get$/,
    permission: "matter:read",
    requestSchema: schemas.privacyNoticeGetRequestSchema,
  },
  {
    method: "privacy_notice.list",
    httpMethod: "GET",
    pattern: /^\/api\/privacy_notice\.list$/,
    permission: "matter:read",
    requestSchema: schemas.privacyNoticeListRequestSchema,
  },
  {
    method: "privacy_notice.create",
    httpMethod: "POST",
    pattern: /^\/api\/privacy_notice\.create$/,
    permission: "admin:*",
    requestSchema: schemas.privacyNoticeCreateRequestSchema,
  },
  {
    method: "privacy_notice.update",
    httpMethod: "POST",
    pattern: /^\/api\/privacy_notice\.update$/,
    permission: "admin:*",
    requestSchema: schemas.privacyNoticeUpdateRequestSchema,
  },
  // L5 — Processor registry CRUD (admin-only for write, read for all)
  {
    method: "processor.list",
    httpMethod: "GET",
    pattern: /^\/api\/processor\.list$/,
    permission: "matter:read",
    requestSchema: schemas.processorListRequestSchema,
  },
  {
    method: "processor.create",
    httpMethod: "POST",
    pattern: /^\/api\/processor\.create$/,
    permission: "admin:*",
    requestSchema: schemas.processorCreateRequestSchema,
  },
  {
    method: "processor.update",
    httpMethod: "POST",
    pattern: /^\/api\/processor\.update$/,
    permission: "admin:*",
    requestSchema: schemas.processorUpdateRequestSchema,
  },
  // KVKK consent management (Mode 2 production hardening)
  {
    method: "consent.list",
    httpMethod: "GET",
    pattern: /^\/api\/consent\.list$/,
    permission: "matter:read",
    requestSchema: schemas.consentListRequestSchema,
  },
  {
    method: "consent.grant",
    httpMethod: "POST",
    pattern: /^\/api\/consent\.grant$/,
    permission: "admin:*",
    requestSchema: schemas.consentGrantRequestSchema,
  },
  {
    method: "consent.revoke",
    httpMethod: "POST",
    pattern: /^\/api\/consent\.revoke$/,
    permission: "admin:*",
    requestSchema: schemas.consentRevokeRequestSchema,
  },
  // KVKK processing basis management (Mode 2 production hardening)
  {
    method: "processing_basis.list",
    httpMethod: "GET",
    pattern: /^\/api\/processing_basis\.list$/,
    permission: "matter:read",
    requestSchema: schemas.processingBasisListRequestSchema,
  },
  {
    method: "processing_basis.create",
    httpMethod: "POST",
    pattern: /^\/api\/processing_basis\.create$/,
    permission: "admin:*",
    requestSchema: schemas.processingBasisCreateRequestSchema,
  },
  {
    method: "processing_basis.revoke",
    httpMethod: "POST",
    pattern: /^\/api\/processing_basis\.revoke$/,
    permission: "admin:*",
    requestSchema: schemas.processingBasisRevokeRequestSchema,
  },
];

// Calendar feed — token-based, not in the normal route table
export const calendarFeedPattern = /^\/calendar\/[^/]+\.ics$/;
