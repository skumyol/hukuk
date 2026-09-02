import { type NextRequest, NextResponse } from "next/server";
import { ACCESS_TOKEN_COOKIE } from "../../auth-session";

const API_BASE_URL = process.env.HUKUKAI_API_URL ?? "http://localhost:4000";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const token = req.cookies.get(ACCESS_TOKEN_COOKIE)?.value ?? process.env.HUKUKAI_DEV_ACCESS_TOKEN;
  if (!token)
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHENTICATED", message: "No session" } },
      { status: 401 },
    );

  const body = await req.json();
  const res = await fetch(`${API_BASE_URL}/api/document.requestUpload`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
