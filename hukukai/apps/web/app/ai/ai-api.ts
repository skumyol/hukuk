import type { AiAskRequest, AiAskResponse } from "@hukukai/contracts";
import { isApiFailure, requestApi } from "../api-client-client";

export async function askAi(request: AiAskRequest): Promise<AiAskResponse | { error: string }> {
  const result = await requestApi<AiAskResponse>("/api/ai.ask", {
    method: "POST",
    permission: "ai:write",
    body: request,
  });

  if (isApiFailure(result)) {
    return { error: result.kind === "permission_denied" ? "Yetki yok" : "API kullanılamıyor" };
  }

  return result;
}
