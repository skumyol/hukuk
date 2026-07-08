// SPEC-004 §3 — RAG orchestrator: retrieve → mask → route → LLM → verify → persist → respond

import type { AiAskRequest, AiAskResponse, AiCitation, AiClaimResult } from "@hukukai/contracts";
import { eq, inArray } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { retrieve, type RetrievedChunk } from "./retrieval";
import { mask, maskWithNer, unmask, confidence as maskingConfidence, confidenceWithNerCheck } from "./masking";
import { assembleSystemPrompt, assembleContext } from "./prompt-assembly";
import { checkBasis, type BasisResult } from "./basis-gate";
import { routeProvider, isRefusal } from "./router";
import { verifyCitation, verifyClaims, evaluateAnswerContract, type CitationInput, type ClaimInput, type VerifiedCitation, type VerifiedClaim } from "./verify";
import { persistAiRun, persistClaims, persistCitations } from "./persist";
import { runAgentTurn, MAX_AGENT_TURNS } from "./agent";
import { executeTools, formatToolResults } from "./tool-executor";
import { TOOL_PERMISSIONS } from "../kararlar/tool-validator";
import { hasPermission, type PermissionScope } from "../identity/rbac";
import type { JwtClaims } from "../identity/jwt";
import type { Msg } from "../providers/llm/types";

export type Actor = {
  tenantId: string;
  userId: string;
  roles: string[];
};

const MASKING_CONFIDENCE_THRESHOLD = 0.85;
const DEFAULT_MAX_CHUNKS = 5;

// --- LLM response parsing ---

type ParsedLLMClaim = {
  text: string;
  citedChunkIds: string[];
};

type ParsedLLMResponse = {
  claims: ClaimInput[];
  rawText: string;
};

function parseLLMResponse(text: string, chunks: RetrievedChunk[]): ParsedLLMResponse {
  // Try to parse JSON from the model output
  try {
    // Find JSON in the response (model may wrap it in markdown)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as { claims?: ParsedLLMClaim[] };
      if (parsed.claims && Array.isArray(parsed.claims)) {
        const claims: ClaimInput[] = parsed.claims
          .filter((c): c is ParsedLLMClaim => typeof c === "object" && c !== null && "text" in c)
          .map((c) => ({
            claimText: String(c.text),
            citedChunkIds: Array.isArray(c.citedChunkIds)
              ? c.citedChunkIds.map(String)
              : [],
          }));
        return { claims, rawText: text };
      }
    }
  } catch {
    // Fall through to text-based parsing
  }

  // Fallback: treat entire response as a single claim with no citations
  // This will be rejected by the answer contract (zero verified citations)
  return {
    claims: [{ claimText: text.trim(), citedChunkIds: [] }],
    rawText: text,
  };
}

// --- Main orchestrator ---

export async function aiAsk(actor: Actor, request: AiAskRequest): Promise<AiAskResponse> {
  const { tenantId, userId } = actor;
  const matterId = request.matterId;
  const mode = request.mode;
  const maxChunks = request.options?.maxChunks ?? DEFAULT_MAX_CHUNKS;

  // 1. Determine data class
  const dataClass: "public" | "private" = matterId ? "private" : "public";

  // 2. Retrieve chunks
  const chunks = await retrieve(tenantId, matterId, request.message, maxChunks);

  // 3. If private + external provider: mask, check basis, route
  let masked = false;
  let basisResult: BasisResult = { ok: true, basisId: "" };
  let maskMap: { original: string; placeholder: string; type: string }[] = [];

  if (dataClass === "private" && chunks.length > 0) {
    // Check basis for cloud AI processing
    basisResult = await checkBasis({
      tenantId,
      purpose: "cloud_ai_processing",
      dataClass,
    });

    // Mask chunks — single pass collects both masked text and map entries
    // Use maskWithNer for async NER-based name/address detection
    const maskResults = await Promise.all(chunks.map((c) => maskWithNer(c.text)));
    maskMap = maskResults.flatMap((r) => r.map);

    // Check masking confidence using the collected map + NER availability check
    const combinedText = chunks.map((c) => c.text).join(" ");
    const conf = confidenceWithNerCheck(maskMap, combinedText);
    if (conf < MASKING_CONFIDENCE_THRESHOLD) {
      // Low confidence → force local routing (don't use masked text)
      masked = false;
      maskMap = [];
    } else {
      masked = true;
      // Replace chunk text with masked versions for the LLM call
      chunks.forEach((c, i) => {
        c.text = maskResults[i].masked;
      });
    }
  }

  // 4. Route provider
  const routeDecision = routeProvider({ dataClass, masked, basisResult });

  // Check refusal
  if (isRefusal(routeDecision)) {
    // Persist as rejected
    return withTenantContext(tenantId, async (tx) => {
      const runId = await persistAiRun(tx, {
        userId,
        matterId,
        mode,
        dataClass,
        provider: routeDecision.provider.id,
        model: routeDecision.provider.model,
        region: routeDecision.hosting,
        masked,
        processingBasisId: basisResult.ok ? basisResult.basisId : undefined,
        consentId: basisResult.ok ? basisResult.consentId : undefined,
        status: "rejected",
        answer: undefined,
      });

      return {
        runId,
        status: "rejected" as const,
        citations: [],
        claims: [],
        confidence: 0,
        verification: "rejected" as const,
        notice: routeDecision.reason,
        dataClass,
        provider: routeDecision.provider.id,
        model: routeDecision.provider.model,
        masked,
      };
    });
  }

  // 5. Multi-turn agent loop (SPEC-012 §6)
  // Run runAgentTurn() in a bounded loop: LLM → parse tool calls → validate → execute → feed back
  const contextText = assembleContext(chunks);
  const contextChunks = chunks.map((c) => c.text);

  // Build RBAC checker from user roles + TOOL_PERMISSIONS mapping
  const claims: JwtClaims = {
    sub: userId,
    tenant_id: tenantId,
    roles: actor.roles,
    sid: "",
    mfa_verified: false,
    iat: 0,
    exp: 0,
  };
  const rbacChecker = (tool: string): boolean => {
    const scope = TOOL_PERMISSIONS[tool] as PermissionScope | undefined;
    if (!scope) return false;
    return hasPermission(claims, scope);
  };

  let callCountByTool: Record<string, number> = {};
  let conversationHistory: Msg[] = [];
  let finalText = "";
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let providerModel = routeDecision.provider.model;
  let pendingConfirmation: { tool: string; estimate: string } | undefined;

  try {
    for (let turn = 0; turn < MAX_AGENT_TURNS; turn++) {
      const agentResult = await runAgentTurn({
        query: request.message,
        contextChunks,
        provider: routeDecision.provider,
        rbacChecker,
        callCountByTool,
        conversationHistory,
      });

      totalPromptTokens += agentResult.tokenBudgetUsed;

      // pending_confirmation → surface to user, persist as rejected
      if (agentResult.pendingConfirmation) {
        pendingConfirmation = agentResult.pendingConfirmation;
        finalText = agentResult.text;
        break;
      }

      // No tool calls → this is the final answer
      if (agentResult.toolCalls.length === 0) {
        finalText = agentResult.text;
        break;
      }

      // Execute validated tools
      const toolActor = { tenantId, userId };
      const toolResults = await executeTools(toolActor, agentResult.toolCalls, matterId);

      // Update per-tool call counts
      for (const call of agentResult.toolCalls) {
        callCountByTool[call.tool] = (callCountByTool[call.tool] ?? 0) + 1;
      }

      // Feed tool results back as conversation history for next turn
      conversationHistory.push(
        { role: "assistant", content: agentResult.text },
        { role: "user", content: `Araç sonuçları:\n\n${formatToolResults(toolResults)}` },
      );

      // If this was the last turn, use whatever text we have
      if (turn === MAX_AGENT_TURNS - 1) {
        finalText = agentResult.text;
      }
    }
  } catch (err) {
    // LLM provider failure — persist as rejected and return error
    const errMsg = err instanceof Error ? err.message : String(err);
    return withTenantContext(tenantId, async (tx) => {
      const runId = await persistAiRun(tx, {
        userId,
        matterId,
        mode,
        dataClass,
        provider: routeDecision.provider.id,
        model: routeDecision.provider.model,
        region: routeDecision.hosting,
        masked,
        processingBasisId: basisResult.ok ? basisResult.basisId : undefined,
        consentId: basisResult.ok ? basisResult.consentId : undefined,
        confidence: "0.000",
        status: "rejected",
        answer: undefined,
      });
      return {
        runId,
        status: "rejected" as const,
        answer: undefined,
        citations: [],
        claims: [],
        confidence: 0,
        verification: "rejected" as const,
        notice: `LLM sağlayıcı hatası: ${errMsg}`,
        dataClass,
        provider: routeDecision.provider.id,
        model: routeDecision.provider.model,
        masked,
      };
    });
  }

  // If we exhausted turns without a final answer
  if (!finalText) {
    finalText = "Yanıt oluşturulamadı — araç sorguları tamamlandı ancak nihai cevap üretilmedi.";
  }

  // pending_confirmation → persist as rejected and return with confirmation info
  if (pendingConfirmation) {
    return withTenantContext(tenantId, async (tx) => {
      const runId = await persistAiRun(tx, {
        userId,
        matterId,
        mode,
        dataClass,
        provider: routeDecision.provider.id,
        model: providerModel,
        region: routeDecision.hosting,
        masked,
        processingBasisId: basisResult.ok ? basisResult.basisId : undefined,
        consentId: basisResult.ok ? basisResult.consentId : undefined,
        confidence: "0.000",
        status: "rejected",
        answer: undefined,
      });
      return {
        runId,
        status: "rejected" as const,
        answer: undefined,
        citations: [],
        claims: [],
        confidence: 0,
        verification: "rejected" as const,
        notice: `Onay gerekli: ${pendingConfirmation.estimate}`,
        dataClass,
        provider: routeDecision.provider.id,
        model: providerModel,
        masked,
        pendingConfirmation,
      };
    });
  }

  // 6. Parse LLM response
  const parsed = parseLLMResponse(finalText, chunks);

  // 7. Verify citations + claims
  // Get document page counts for citation verification
  const documentPageCounts = await getDocumentPageCounts(tenantId, chunks);

  // Build citation inputs from claims
  const citationInputs: CitationInput[] = [];
  for (const claim of parsed.claims) {
    for (const chunkId of claim.citedChunkIds) {
      const chunk = chunks.find((c) => c.chunkId === chunkId);
      if (chunk) {
        citationInputs.push({
          documentId: chunk.documentId,
          chunkId: chunk.chunkId,
          page: chunk.page,
          snippet: chunk.text.slice(0, 200),
        });
      }
    }
  }

  // Deduplicate citations by chunkId
  const uniqueCitationInputs = citationInputs.filter(
    (c, i, arr) => arr.findIndex((x) => x.chunkId === c.chunkId) === i,
  );

  const verifiedCitations: VerifiedCitation[] = uniqueCitationInputs.map((c) =>
    verifyCitation(c, chunks, documentPageCounts),
  );

  const verifiedClaims: VerifiedClaim[] = verifyClaims(parsed.claims, chunks);

  // 8. Answer contract
  const contract = evaluateAnswerContract(verifiedCitations, verifiedClaims);

  // 9. Unmask answer if masked
  let answer: string | undefined;
  if (contract.status === "answered") {
    answer = parsed.rawText;
    if (masked && maskMap.length > 0) {
      answer = unmask(answer, maskMap);
    }
  }

  // 10. Persist
  const confidenceStr = contract.confidence.toFixed(3);

  return withTenantContext(tenantId, async (tx) => {
    const runId = await persistAiRun(tx, {
      userId,
      matterId,
      mode,
      dataClass,
      provider: routeDecision.provider.id,
      model: providerModel,
      region: routeDecision.hosting,
      masked,
      processingBasisId: basisResult.ok ? basisResult.basisId : undefined,
      consentId: basisResult.ok ? basisResult.consentId : undefined,
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      confidence: confidenceStr,
      status: contract.status,
      answer,
    });

    // Persist claims
    await persistClaims(
      tx,
      verifiedClaims.map((c) => ({
        aiRunId: runId,
        claimText: c.claimText,
        verification: c.verification,
        reason: c.reason,
      })),
    );

    // Persist citations
    await persistCitations(
      tx,
      verifiedCitations.map((c) => ({
        aiRunId: runId,
        documentId: c.documentId,
        chunkId: c.chunkId,
        page: c.page,
        snippet: c.snippet,
        verification: c.verification,
      })),
    );

    // Build response
    const citations: AiCitation[] = verifiedCitations.map((c) => ({
      documentId: c.documentId,
      chunkId: c.chunkId,
      page: c.page,
      snippet: c.snippet ?? "",
      verification: c.verification,
    }));

    const claimsResult: AiClaimResult[] = verifiedClaims.map((c) => ({
      claimText: c.claimText,
      verification: c.verification,
      reason: c.reason,
    }));

    return {
      runId,
      status: contract.status,
      answer,
      citations,
      claims: claimsResult,
      confidence: contract.confidence,
      verification: contract.verification,
      notice: contract.notice,
      dataClass,
      provider: routeDecision.provider.id,
      model: providerModel,
      masked,
    };
  });
}

// --- Helpers ---

async function getDocumentPageCounts(
  tenantId: string,
  chunks: RetrievedChunk[],
): Promise<Map<string, number>> {
  const documentIds = [...new Set(chunks.map((c) => c.documentId))];
  if (documentIds.length === 0) return new Map();

  return withTenantContext(tenantId, async (tx) => {
    const docs = await tx
      .select({
        id: schema.document.id,
        pageCount: schema.document.pageCount,
      })
      .from(schema.document)
      .where(inArray(schema.document.id, documentIds));

    const map = new Map<string, number>();
    for (const doc of docs) {
      if (doc.pageCount !== null) {
        map.set(doc.id, doc.pageCount);
      }
    }
    return map;
  });
}

// --- Streaming variant (SPEC-004 §11) ---
// Returns an AsyncIterable of SSE-formatted chunks for real-time UI updates.
// The orchestrator does retrieve → mask → route → stream LLM → verify → persist.
// TODO(D33): Multi-turn streaming not yet wired — aiAskStream stays single-turn.

export type StreamDelta =
  | { type: "text"; content: string }
  | { type: "done"; runId: string; status: string; confidence: number }
  | { type: "error"; message: string };

export async function* aiAskStream(
  actor: Actor,
  request: AiAskRequest,
): AsyncIterable<StreamDelta> {
  const { tenantId, userId } = actor;
  const matterId = request.matterId;
  const mode = request.mode;
  const maxChunks = request.options?.maxChunks ?? DEFAULT_MAX_CHUNKS;

  const dataClass: "public" | "private" = matterId ? "private" : "public";
  const chunks = await retrieve(tenantId, matterId, request.message, maxChunks);

  let masked = false;
  let basisResult: BasisResult = { ok: true, basisId: "" };
  let maskMap: { original: string; placeholder: string; type: string }[] = [];

  if (dataClass === "private" && chunks.length > 0) {
    basisResult = await checkBasis({ tenantId, purpose: "cloud_ai_processing", dataClass });
    const maskResults = await Promise.all(chunks.map((c) => maskWithNer(c.text)));
    maskMap = maskResults.flatMap((r) => r.map);
    const combinedText = chunks.map((c) => c.text).join(" ");
    const conf = confidenceWithNerCheck(maskMap, combinedText);
    if (conf < MASKING_CONFIDENCE_THRESHOLD) {
      masked = false;
      maskMap = [];
    } else {
      masked = true;
      chunks.forEach((c, i) => {
        c.text = maskResults[i].masked;
      });
    }
  }

  const routeDecision = routeProvider({ dataClass, masked, basisResult });

  if (isRefusal(routeDecision)) {
    yield { type: "error", message: routeDecision.reason };
    return;
  }

  const systemPrompt = assembleSystemPrompt(dataClass, masked);
  const contextText = assembleContext(chunks);
  const userMessage = `Bağlam:\n${contextText}\n\nSoru: ${request.message}`;

  let fullText = "";
  try {
    for await (const delta of routeDecision.provider.chatStream(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
      { temperature: 0.2, maxTokens: 2000 },
    )) {
      if (delta.text) {
        const text = masked && maskMap.length > 0 ? unmask(delta.text, maskMap) : delta.text;
        fullText += delta.text;
        yield { type: "text", content: text };
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    yield { type: "error", message: `LLM sağlayıcı hatası: ${errMsg}` };
    return;
  }

  // Persist the completed stream
  const parsed = parseLLMResponse(fullText, chunks);
  const documentPageCounts = await getDocumentPageCounts(tenantId, chunks);

  const citationInputs: CitationInput[] = [];
  for (const claim of parsed.claims) {
    for (const chunkId of claim.citedChunkIds) {
      const chunk = chunks.find((c) => c.chunkId === chunkId);
      if (chunk) {
        citationInputs.push({
          documentId: chunk.documentId,
          chunkId: chunk.chunkId,
          page: chunk.page,
          snippet: chunk.text.slice(0, 200),
        });
      }
    }
  }

  const uniqueCitationInputs = citationInputs.filter(
    (c, i, arr) => arr.findIndex((x) => x.chunkId === c.chunkId) === i,
  );

  const verifiedCitations: VerifiedCitation[] = uniqueCitationInputs.map((c) =>
    verifyCitation(c, chunks, documentPageCounts),
  );
  const verifiedClaims: VerifiedClaim[] = verifyClaims(parsed.claims, chunks);
  const contract = evaluateAnswerContract(verifiedCitations, verifiedClaims);

  let answer: string | undefined;
  if (contract.status === "answered") {
    answer = parsed.rawText;
    if (masked && maskMap.length > 0) {
      answer = unmask(answer, maskMap);
    }
  }

  const confidenceStr = contract.confidence.toFixed(3);
  const runId = await withTenantContext(tenantId, async (tx) => {
    const id = await persistAiRun(tx, {
      userId,
      matterId,
      mode,
      dataClass,
      provider: routeDecision.provider.id,
      model: routeDecision.provider.model,
      region: routeDecision.hosting,
      masked,
      processingBasisId: basisResult.ok ? basisResult.basisId : undefined,
      consentId: basisResult.ok ? basisResult.consentId : undefined,
      confidence: confidenceStr,
      status: contract.status,
      answer,
    });

    await persistClaims(
      tx,
      verifiedClaims.map((c) => ({
        aiRunId: id,
        claimText: c.claimText,
        verification: c.verification,
        reason: c.reason,
      })),
    );

    await persistCitations(
      tx,
      verifiedCitations.map((c) => ({
        aiRunId: id,
        documentId: c.documentId,
        chunkId: c.chunkId,
        page: c.page,
        snippet: c.snippet,
        verification: c.verification,
      })),
    );

    return id;
  });

  yield {
    type: "done",
    runId,
    status: contract.status,
    confidence: contract.confidence,
  };
}
