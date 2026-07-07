import { sendToHelper } from "../native-messaging";

async function handleSyncRequest(): Promise<void> {
  const response = await sendToHelper({ kind: "detect_session" });
  if (response.kind === "session_status") {
    console.log("[HukukAI BG] Session status:", response.active, response.pageType);
  }
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message: unknown) => {
    if (typeof message === "object" && message !== null && "action" in message) {
      const action = (message as { action: string }).action;
      if (action === "sync") {
        handleSyncRequest().catch(console.error);
      }
    }
  });
}
