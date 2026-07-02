import type { ApiModuleDescriptor } from "../shared";

export const viewerModule: ApiModuleDescriptor = {
  name: "viewer",
  specs: ["SPEC-010"],
  summary:
    "Tenant-scoped presigned document viewing, PDF.js source anchors, and SSE event stream hooks.",
  status: "scaffold",
};
