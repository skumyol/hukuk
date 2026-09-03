import { type NextRequest, NextResponse } from "next/server";

const ACCESS_TOKEN_COOKIE = "hukukai_access_token";

function authBypassEnabled(): boolean {
  return process.env.ENABLE_MOCK_DATA === "true" || Boolean(process.env.HUKUKAI_DEV_ACCESS_TOKEN);
}

export function proxy(request: NextRequest) {
  if (authBypassEnabled()) {
    return NextResponse.next();
  }

  const hasAccessToken = Boolean(request.cookies.get(ACCESS_TOKEN_COOKIE)?.value);
  if (hasAccessToken) {
    return NextResponse.next();
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/((?!login|kayit|_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml|api|kratos|\\.well-known|events).*)",
  ],
};
