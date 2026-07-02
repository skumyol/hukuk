import type {
  CalendarTokenCreateResponse,
  CalendarTokenRevokeResponse,
  NotificationListResponse,
  NotificationMarkReadResponse,
  NotificationPrefGetResponse,
  NotificationPrefUpdateResponse,
} from "@hukukai/contracts";
import { revalidatePath } from "next/cache";
import { isApiFailure, requestApi } from "./api-client";

export async function getUnreadNotificationCount(): Promise<number> {
  const result = await requestApi<NotificationListResponse>(
    "/api/notification.list?unreadOnly=true&limit=1",
    { permission: "notification:read" },
  );
  if (isApiFailure(result)) return 0;
  return result.items.length;
}

export async function getNotifications(
  unreadOnly = false,
): Promise<NotificationListResponse["items"]> {
  const result = await requestApi<NotificationListResponse>(
    `/api/notification.list?limit=50${unreadOnly ? "&unreadOnly=true" : ""}`,
    { permission: "notification:read" },
  );
  if (isApiFailure(result)) return [];
  return result.items;
}

export async function getNotificationPrefs() {
  const result = await requestApi<NotificationPrefGetResponse>("/api/notification.pref.get", {
    permission: "notification:read",
  });
  if (isApiFailure(result)) return { items: [] };
  return result;
}

export async function markNotificationReadAction(formData: FormData): Promise<void> {
  "use server";

  const id = formData.get("id");
  if (!id || typeof id !== "string") return;

  const result = await requestApi<NotificationMarkReadResponse>("/api/notification.markRead", {
    method: "POST",
    permission: "notification:write",
    body: { id },
  });

  if (!isApiFailure(result)) {
    revalidatePath("/bildirimler");
    revalidatePath("/");
  }
}

export async function updateNotificationPrefAction(formData: FormData): Promise<void> {
  "use server";

  const kind = formData.get("kind");
  if (!kind || typeof kind !== "string") return;

  const body: Record<string, unknown> = { kind };
  const inApp = formData.get("inApp");
  const email = formData.get("email");
  const sms = formData.get("sms");
  const digest = formData.get("digest");

  if (inApp !== null) body.inApp = inApp === "true";
  if (email !== null) body.email = email === "true";
  if (sms !== null) body.sms = sms === "true";
  if (digest && typeof digest === "string") body.digest = digest;

  const result = await requestApi<NotificationPrefUpdateResponse>("/api/notification.pref.update", {
    method: "POST",
    permission: "notification:write",
    body,
  });

  if (!isApiFailure(result)) {
    revalidatePath("/bildirimler");
  }
}

export async function createCalendarTokenAction(): Promise<void> {
  "use server";

  const result = await requestApi<CalendarTokenCreateResponse>("/api/calendar.token.create", {
    method: "POST",
    permission: "notification:read",
  });

  if (!isApiFailure(result)) {
    revalidatePath("/bildirimler");
  }
}

export async function revokeCalendarTokenAction(formData: FormData): Promise<void> {
  "use server";

  const id = formData.get("id");
  if (!id || typeof id !== "string") return;

  const result = await requestApi<CalendarTokenRevokeResponse>("/api/calendar.token.revoke", {
    method: "POST",
    permission: "notification:write",
    body: { id },
  });

  if (!isApiFailure(result)) {
    revalidatePath("/bildirimler");
  }
}
