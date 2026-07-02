import type { ApiModuleDescriptor } from "../shared";

export const identityModule: ApiModuleDescriptor = {
  name: "identity",
  specs: ["SPEC-006"],
  summary:
    "Ory/Kratos identity bridge, tenant-scoped JWT sessions, MFA, recovery, and RBAC claims.",
  status: "scaffold",
};
