import type { ApiModuleDescriptor } from "../shared";

export const onboardingModule: ApiModuleDescriptor = {
  name: "onboarding",
  specs: ["SPEC-011"],
  summary:
    "Tenant bootstrap scaffold plus implemented CSV import preview/commit jobs, dedupe, import profiles, and audit. Batch UDF/document import remains in the document pipeline backlog.",
  status: "scaffold",
};
