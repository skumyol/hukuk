import type { ApiModuleDescriptor } from "../shared";

export const operationsModule: ApiModuleDescriptor = {
  name: "operations",
  specs: ["SPEC-007"],
  summary:
    "Deployment readiness hooks, health checks, rate-limit integration, backup/restore evidence, and ops runbooks.",
  status: "scaffold",
};
