"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { useSSEEvents } from "./use-sse-events";

// SPEC-010 Part B — SSE-powered live update wrapper
// Wraps the app shell to listen for server events and trigger
// router refreshes when relevant data changes.
export function LiveUpdateProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const onJobUpdated = React.useCallback(() => {
    router.refresh();
  }, [router]);

  const onNotificationCreated = React.useCallback(() => {
    router.refresh();
  }, [router]);

  const onDeadlineChanged = React.useCallback(() => {
    router.refresh();
  }, [router]);

  useSSEEvents({
    onJobUpdated,
    onNotificationCreated,
    onDeadlineChanged,
  });

  return <>{children}</>;
}
