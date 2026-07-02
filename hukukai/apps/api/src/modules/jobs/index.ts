import type { ApiModuleDescriptor } from "../shared";

export const jobsModule: ApiModuleDescriptor = {
  name: "jobs",
  specs: ["SPEC-008"],
  summary:
    "Graphile Worker queue adapter, business job rows, retries, dead letters, replay, and stuck-job handling.",
  status: "scaffold",
};
