export type UUID = string;
export type ISODateTime = string;

export type Tenant = {
  id: UUID;
  name: string;
  dataRegion: "TR";
  packageCode: "starter" | "growth" | "enterprise";
};

export type User = {
  id: UUID;
  tenantId: UUID;
  name: string;
  email: string;
  roleIds: UUID[];
};

export type Matter = {
  id: UUID;
  tenantId: UUID;
  title: string;
  kind: "litigation" | "enforcement" | "advisory" | "mediation";
  status: "open" | "waiting" | "closed" | "archived";
  ownerUserId: UUID;
};

export type EnforcementFile = {
  id: UUID;
  tenantId: UUID;
  matterId: UUID;
  creditorName: string;
  debtorName: string;
  principalAmountTRY: number;
  stage: "preparation" | "submitted" | "served" | "collection" | "closed";
};

export type Deadline = {
  id: UUID;
  tenantId: UUID;
  matterId: UUID;
  label: string;
  dueAt: ISODateTime;
  source: "manual" | "uyap" | "ai_suggested";
  confirmation: "confirmed" | "needs_review";
};

export type UyapJob = {
  id: UUID;
  tenantId: UUID;
  matterId?: UUID;
  kind: "portal_assist" | "document_send" | "query" | "xml_prepare";
  status: "draft" | "awaiting_user" | "running" | "succeeded" | "failed";
  requiresUserConfirmation: boolean;
};

export type AuditEvent = {
  id: UUID;
  tenantId: UUID;
  actorUserId: UUID;
  action: string;
  resourceType: string;
  resourceId: UUID;
  occurredAt: ISODateTime;
  metadata?: Record<string, unknown>;
};
