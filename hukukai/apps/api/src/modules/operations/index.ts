import type { ApiModuleDescriptor } from "../shared";

export const operationsModule: ApiModuleDescriptor = {
  name: "operations",
  specs: ["SPEC-007"],
  summary:
    "Deployment readiness hooks, health check readiness probe (DB + Kratos + Graphile queue), per-tenant rate limiting, backup/restore scripts, and ops runbooks.",
  status: "wip",
};
