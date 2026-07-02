import type { ApiModuleDescriptor } from "../shared";

export const auditModule: ApiModuleDescriptor = {
  name: "audit",
  specs: ["SPEC-001", "SPEC-007"],
  summary:
    "Append-only audit events, sensitive-action logging, hash-chain option, and compliance evidence.",
  status: "scaffold",
};
