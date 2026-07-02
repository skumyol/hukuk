import type { SpecId } from "@hukukai/contracts";

type ScreenStatus = "scaffold" | "blocked_legal" | "deferred";

type ScreenState =
  | "loading"
  | "empty"
  | "permission_denied"
  | "needs_review"
  | "failed_retryable"
  | "api_unavailable"
  | "helper_unavailable"
  | "partial_data";

export type WebScreenDescriptor = {
  route: string;
  label: string;
  purpose: string;
  specs: SpecId[];
  requiredStates: ScreenState[];
  status: ScreenStatus;
  blockedBy?: string;
};

const allRequiredStates: ScreenState[] = [
  "loading",
  "empty",
  "permission_denied",
  "needs_review",
  "failed_retryable",
  "api_unavailable",
  "helper_unavailable",
  "partial_data",
];

export const webScreenMap: WebScreenDescriptor[] = [
  {
    route: "/",
    label: "Operasyon Paneli",
    purpose: "Daily legal operations command center.",
    specs: ["SPEC-002", "SPEC-003", "SPEC-004", "SPEC-009", "SPEC-013", "SPEC-017", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "scaffold",
  },
  {
    route: "/davalar",
    label: "Davalar",
    purpose: "Scan, filter, and open matters.",
    specs: ["SPEC-002", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "scaffold",
  },
  {
    route: "/davalar/[matterId]",
    label: "Dava Çalışma Alanı",
    purpose:
      "One-matter workspace with tabs, status, risk, UYAP, documents, deadlines, and AI context.",
    specs: ["SPEC-002", "SPEC-003", "SPEC-004", "SPEC-009", "SPEC-010", "SPEC-013", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "scaffold",
  },
  {
    route: "/sureler",
    label: "Süreler",
    purpose: "Prevent missed deadlines with source, confirmation, and calculation visibility.",
    specs: ["SPEC-002", "SPEC-009", "SPEC-013", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "blocked_legal",
    blockedBy:
      "Awaiting lawyer-approved fixtures for docs/product/avukat-gorusme-sure-hesaplama.md",
  },
  {
    route: "/durusmalar",
    label: "Duruşmalar",
    purpose: "Prepare hearings and track hearing-related tasks, documents, and outcomes.",
    specs: ["SPEC-002", "SPEC-009", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "scaffold",
  },
  {
    route: "/belgeler",
    label: "Belgeler",
    purpose: "Document list, viewer, metadata, OCR confidence, citations, and AI notes.",
    specs: ["SPEC-005", "SPEC-010", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "scaffold",
  },
  {
    route: "/uyap-isleri",
    label: "UYAP İşleri",
    purpose: "Explicitly review and approve UYAP-adjacent work before helper execution.",
    specs: ["SPEC-003", "SPEC-008", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "scaffold",
  },
  {
    route: "/ai",
    label: "AI Çalışma Alanı",
    purpose: "Verified AI workbench with citations, confidence, masking, and refusal states.",
    specs: ["SPEC-004", "SPEC-012", "SPEC-017", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "scaffold",
  },
  {
    route: "/raporlar",
    label: "Raporlar",
    purpose: "Operational, deadline, UYAP, AI quality, and finance summaries.",
    specs: ["SPEC-001", "SPEC-002", "SPEC-017", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "deferred",
  },
  {
    route: "/ayarlar",
    label: "Ayarlar",
    purpose:
      "Büro, users, permissions, helper pairing, notification, AI, data residency, and audit settings.",
    specs: ["SPEC-001", "SPEC-003", "SPEC-006", "SPEC-007", "SPEC-018"],
    requiredStates: allRequiredStates,
    status: "scaffold",
  },
];

export const primaryWebRoutes = webScreenMap.map((screen) => screen.route);
