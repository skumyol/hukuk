import { helperCapabilities, helperCapabilityStatus } from "./capabilities";

console.log(
  JSON.stringify(
    {
      service: "hukukai-native-helper",
      status: helperCapabilityStatus.status,
      capabilities: helperCapabilities,
      reason: helperCapabilityStatus.reason,
    },
    null,
    2,
  ),
);
