import type { ApiModuleDescriptor } from "../shared";

export const notificationsModule: ApiModuleDescriptor = {
  name: "notifications",
  specs: ["SPEC-009"],
  summary:
    "In-app/email/SMS notifications, preferences, deadline/hearing alerts, digests, and iCal feeds.",
  status: "scaffold",
};
