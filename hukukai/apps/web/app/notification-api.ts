import type {
  NotificationListResponse,
  NotificationPrefGetResponse,
} from "@hukukai/contracts";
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

