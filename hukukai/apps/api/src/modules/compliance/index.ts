import type { ApiModuleDescriptor } from "../shared";

export const complianceModule: ApiModuleDescriptor = {
  name: "compliance",
  specs: ["SPEC-001", "SPEC-007"],
  summary:
    "KVKK data subject rights: per-tenant data export (portability), crypto-shred delete, retention policy CRUD + scheduled sweep, backup status endpoint.",
  status: "active",
};
