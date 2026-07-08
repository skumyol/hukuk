import { cookies } from "next/headers";

export const ACCESS_TOKEN_COOKIE = "hukukai_access_token";
export const REFRESH_TOKEN_COOKIE = "hukukai_refresh_token";

export async function getAccessToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(ACCESS_TOKEN_COOKIE)?.value ?? process.env.HUKUKAI_DEV_ACCESS_TOKEN;
}

export async function hasWebSession(): Promise<boolean> {
  return Boolean(await getAccessToken());
}
