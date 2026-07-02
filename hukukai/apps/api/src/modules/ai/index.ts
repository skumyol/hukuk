import type { ApiModuleDescriptor } from "../shared";

export const aiModule: ApiModuleDescriptor = {
  name: "ai",
  specs: ["SPEC-004", "SPEC-012", "SPEC-017"],
  summary:
    "RAG orchestration, PII masking, processing-basis gate, provider routing, citations, verification, tools, and eval harness.",
  status: "scaffold",
};
