import type { ApiModuleDescriptor } from "../shared";

export const reportsModule: ApiModuleDescriptor = {
  name: "reports",
  specs: ["SPEC-007"],
  summary:
    "Tenant-scoped operational reports covering matters, deadline risk, UYAP queue status, finance totals, and compliance/backup readiness.",
  status: "active",
};
