export type SpecId =
  | "SPEC-001"
  | "SPEC-002"
  | "SPEC-003"
  | "SPEC-004"
  | "SPEC-005"
  | "SPEC-006"
  | "SPEC-007"
  | "SPEC-008"
  | "SPEC-009"
  | "SPEC-010"
  | "SPEC-011"
  | "SPEC-012"
  | "SPEC-013"
  | "SPEC-014"
  | "SPEC-015"
  | "SPEC-016"
  | "SPEC-017"
  | "SPEC-018";

export type ImplementationStatus =
  | "scaffold"
  | "wip"
  | "active"
  | "blocked_legal"
  | "blocked_signoff"
  | "deferred";

export type SpecCodeMap = {
  spec: SpecId;
  title: string;
  docPath: string;
  ownerPaths: string[];
  status: ImplementationStatus;
  blocker?: string;
};

export const specCodeMap: SpecCodeMap[] = [
  {
    spec: "SPEC-001",
    title: "Data model & RLS",
    docPath: "docs/specs/001-data-model.md",
    ownerPaths: ["apps/api/src/db", "packages/domain/src"],
    status: "wip",
  },
  {
    spec: "SPEC-002",
    title: "API contract - dava core",
    docPath: "docs/specs/002-api-contract-dava-core.md",
    ownerPaths: ["packages/contracts/src", "apps/api/src/modules/matters"],
    status: "active",
  },
  {
    spec: "SPEC-003",
    title: "UYAP helper bridge",
    docPath: "docs/specs/003-uyap-helper-bridge.md",
    ownerPaths: [
      "apps/native-helper/src/bridge",
      "apps/native-helper/src/commands",
      "apps/native-helper/src/portal",
      "apps/native-helper/src/updates",
      "apps/uyap-extension",
      "apps/api/src/modules/uyap",
      "apps/web/app/uyap-isleri",
      "apps/web/app/helper-bridge.ts",
    ],
    status: "active",
  },
  {
    spec: "SPEC-004",
    title: "AI workspace contracts",
    docPath: "docs/specs/004-ai-workspace-contracts.md",
    ownerPaths: ["apps/api/src/modules/ai", "packages/contracts/src"],
    status: "wip",
  },
  {
    spec: "SPEC-005",
    title: "Document ingestion pipeline",
    docPath: "docs/specs/005-document-ingestion-pipeline.md",
    ownerPaths: ["apps/api/src/modules/documents", "apps/api/src/workers"],
    status: "active",
  },
  {
    spec: "SPEC-006",
    title: "Auth & identity",
    docPath: "docs/specs/006-auth-identity.md",
    ownerPaths: ["apps/api/src/modules/identity"],
    status: "active",
  },
  {
    spec: "SPEC-007",
    title: "Deployment & operations",
    docPath: "docs/specs/007-deployment-operations.md",
    ownerPaths: ["apps/api/src/modules/operations"],
    status: "wip",
  },
  {
    spec: "SPEC-008",
    title: "Job queue & worker",
    docPath: "docs/specs/008-job-queue-worker.md",
    ownerPaths: ["apps/api/src/modules/jobs", "apps/api/src/workers"],
    status: "active",
  },
  {
    spec: "SPEC-009",
    title: "Notifications & calendar",
    docPath: "docs/specs/009-notifications-calendar.md",
    ownerPaths: ["apps/api/src/modules/notifications"],
    status: "active",
  },
  {
    spec: "SPEC-010",
    title: "Document viewer & realtime",
    docPath: "docs/specs/010-document-viewer-realtime.md",
    ownerPaths: ["apps/api/src/modules/viewer", "apps/web/app"],
    status: "active",
  },
  {
    spec: "SPEC-011",
    title: "Tenant onboarding & import",
    docPath: "docs/specs/011-tenant-onboarding-import.md",
    ownerPaths: ["apps/api/src/modules/onboarding"],
    status: "wip",
  },
  {
    spec: "SPEC-012",
    title: "Agent tools & MCP",
    docPath: "docs/specs/012-agent-tools-mcp.md",
    ownerPaths: ["apps/api/src/modules/ai", "apps/api/src/modules/kararlar"],
    status: "wip",
  },
  {
    spec: "SPEC-013",
    title: "Deadline engine & legal calculators",
    docPath: "docs/specs/013-deadline-legal-calculators.md",
    ownerPaths: ["apps/api/src/modules/deadlines"],
    status: "wip",
  },
  {
    spec: "SPEC-014",
    title: "Document templates",
    docPath: "docs/specs/014-document-templates.md",
    ownerPaths: ["apps/api/src/modules/templates"],
    status: "wip",
    blocker:
      "Risk levels + structured schema fields blocked on lawyer sign-off; CRUD/prompt/export implemented",
  },
  {
    spec: "SPEC-015",
    title: "Audio transcription",
    docPath: "docs/specs/015-audio-transcription.md",
    ownerPaths: ["apps/api/src/modules/transcription"],
    status: "wip",
  },
  {
    spec: "SPEC-016",
    title: "UYAP Kurumsal Web Servisi",
    docPath: "docs/specs/016-uyap-kurumsal-web-servisi.md",
    ownerPaths: ["apps/api/src/modules/uyap"],
    status: "deferred",
  },
  {
    spec: "SPEC-017",
    title: "AI evaluation harness",
    docPath: "docs/specs/017-eval-harness.md",
    ownerPaths: ["apps/api/src/modules/ai"],
    status: "wip",
  },
  {
    spec: "SPEC-018",
    title: "Avukat dashboard UI",
    docPath: "docs/specs/018-avukat-dashboard-ui.md",
    ownerPaths: ["apps/web/app", "packages/ui/src"],
    status: "wip",
  },
];

export const requiredSpecIds: SpecId[] = specCodeMap.map((entry) => entry.spec);
