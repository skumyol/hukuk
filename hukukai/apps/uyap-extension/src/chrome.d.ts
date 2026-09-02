declare const chrome: {
  runtime: {
    connectNative(hostName: string): ChromePort;
    lastError?: { message: string };
    id?: string;
    onMessage?: {
      addListener(
        listener: (
          message: unknown,
          sender: unknown,
          sendResponse: (response: unknown) => void,
        ) => void,
      ): void;
    };
  };
  tabs?: {
    query(queryInfo: { active: boolean; currentWindow: boolean }): Promise<ChromeTab[]>;
  };
  scripting?: {
    executeScript(tabId: number, details: unknown): Promise<unknown>;
  };
  storage?: {
    local: {
      get(keys?: string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
  };
};

interface ChromeTab {
  id?: number;
  url?: string;
  title?: string;
}

interface ChromePort {
  postMessage(message: unknown): void;
  onMessage: {
    addListener(listener: (msg: unknown) => void): void;
  };
  onDisconnect: {
    addListener(listener: () => void): void;
  };
  disconnect(): void;
}
