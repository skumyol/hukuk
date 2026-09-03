"use client";

import * as React from "react";

// SPEC-010 Part B — SSE client hook for real-time web updates
// Connects to GET /events on the API, parses WebEvent messages,
// and calls the appropriate query invalidation callback.

type WebEvent =
  | { type: "job.updated"; jobId: string; kind: string; status: string }
  | { type: "document.updated"; documentId: string; status: string }
  | { type: "notification.created"; notificationId: string }
  | { type: "deadline.changed"; deadlineId: string }
  | { type: "ping" };

type EventCallbacks = {
  onJobUpdated?: (jobId: string, kind: string, status: string) => void;
  onDocumentUpdated?: (documentId: string, status: string) => void;
  onNotificationCreated?: (notificationId: string) => void;
  onDeadlineChanged?: (deadlineId: string) => void;
};

export function useSSEEvents(callbacks: EventCallbacks): void {
  const callbacksRef = React.useRef(callbacks);
  callbacksRef.current = callbacks;

  React.useEffect(() => {
    // Use relative URL so nginx proxies to the API container.
    // The SSE endpoint is at /events on the API, proxied by nginx.
    const eventsUrl = "/events";

    // Only connect if we're in the browser
    if (typeof window === "undefined") return;

    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      es = new EventSource(eventsUrl, { withCredentials: true });

      es.addEventListener("job.updated", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data) as WebEvent;
          if (data.type === "job.updated") {
            callbacksRef.current.onJobUpdated?.(data.jobId, data.kind, data.status);
          }
        } catch {
          // Ignore malformed events
        }
      });

      es.addEventListener("document.updated", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data) as WebEvent;
          if (data.type === "document.updated") {
            callbacksRef.current.onDocumentUpdated?.(data.documentId, data.status);
          }
        } catch {
          // Ignore
        }
      });

      es.addEventListener("notification.created", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data) as WebEvent;
          if (data.type === "notification.created") {
            callbacksRef.current.onNotificationCreated?.(data.notificationId);
          }
        } catch {
          // Ignore
        }
      });

      es.addEventListener("deadline.changed", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data) as WebEvent;
          if (data.type === "deadline.changed") {
            callbacksRef.current.onDeadlineChanged?.(data.deadlineId);
          }
        } catch {
          // Ignore
        }
      });

      es.onerror = () => {
        es?.close();
        es = null;
        // Reconnect after 3s (EventSource auto-reconnects, but we handle it manually
        // to ensure Last-Event-ID is sent)
        reconnectTimer = setTimeout(connect, 3000);
      };
    }

    connect();

    return () => {
      es?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, []);
}
