import type { ApiModuleDescriptor } from "../shared";

export const onboardingModule: ApiModuleDescriptor = {
  name: "onboarding",
  specs: ["SPEC-011"],
  summary:
    "Tenant bootstrap, import dry-runs, CSV/UDF batch import jobs, dedupe, rollback, and audit.",
  status: "scaffold",
};
