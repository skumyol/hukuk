import type { SpecId } from "@hukukai/contracts";

export type WorkerDescriptor = {
  name: string;
  specs: SpecId[];
  status: "active" | "scaffold" | "blocked_legal" | "deferred";
};

export const workerRegistry: WorkerDescriptor[] = [
  { name: "document-process", specs: ["SPEC-005", "SPEC-008"], status: "scaffold" },
  { name: "uyap-job", specs: ["SPEC-003", "SPEC-008"], status: "scaffold" },
  { name: "ai-run", specs: ["SPEC-004", "SPEC-017"], status: "scaffold" },
  { name: "deadline-calc", specs: ["SPEC-013"], status: "scaffold" },
  { name: "export", specs: ["SPEC-014", "SPEC-008"], status: "scaffold" },
  { name: "transcribe", specs: ["SPEC-015"], status: "deferred" },
  { name: "backup-restore-drill", specs: ["SPEC-007", "SPEC-008"], status: "active" },
  { name: "compliance", specs: ["SPEC-001", "SPEC-007"], status: "active" },
  { name: "queue-infrastructure", specs: ["SPEC-008"], status: "active" },
];
