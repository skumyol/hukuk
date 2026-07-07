import { helperCapabilities, helperCapabilityStatus } from "./capabilities";
import { startBridgeServer } from "./bridge";

const port = await startBridgeServer();

console.log(
  JSON.stringify(
    {
      service: "hukukai-native-helper",
      status: helperCapabilityStatus.status,
      capabilities: helperCapabilities,
      reason: helperCapabilityStatus.reason,
      bridgePort: port,
    },
    null,
    2,
  ),
);
