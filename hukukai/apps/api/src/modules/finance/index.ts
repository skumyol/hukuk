import type { ApiModuleDescriptor } from "../shared";

export const financeModule: ApiModuleDescriptor = {
  name: "finance",
  specs: ["SPEC-001", "SPEC-013"],
  summary:
    "Kurus-based ledger accounts, entries, reversals, legal money calculators, and future icra reuse.",
  status: "blocked_legal",
};
