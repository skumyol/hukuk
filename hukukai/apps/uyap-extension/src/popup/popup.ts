import { sendToHelper } from "../native-messaging";

const statusEl = document.getElementById("status") as HTMLDivElement;
const syncBtn = document.getElementById("syncBtn") as HTMLButtonElement;

async function checkConnection(): Promise<void> {
  const response = await sendToHelper({ kind: "ping" });

  if (response.kind === "pong") {
    statusEl.className = "status active";
    statusEl.textContent = "Connected to HukukAI Helper";
    syncBtn.disabled = false;
  } else {
    statusEl.className = "status error";
    statusEl.textContent = "Helper not connected";
    syncBtn.disabled = true;
  }
}

syncBtn.addEventListener("click", async () => {
  statusEl.className = "status idle";
  statusEl.textContent = "Syncing...";
  syncBtn.disabled = true;

  const [tab] = (await chrome.tabs?.query({ active: true, currentWindow: true })) ?? [];
  if (tab?.id) {
    chrome.scripting?.executeScript(tab.id, {
      target: { tabId: tab.id },
      func: () => window.dispatchEvent(new CustomEvent("hukukai:sync")),
    });
  }

  setTimeout(() => {
    statusEl.className = "status active";
    statusEl.textContent = "Sync triggered. Check console for details.";
    syncBtn.disabled = false;
  }, 1000);
});

checkConnection().catch(() => {
  statusEl.className = "status error";
  statusEl.textContent = "Helper not connected";
});
