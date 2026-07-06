// SPEC-004 §7 — Provider routing (enforced centrally, ADR-005)
// data_class='public' → any cost-effective provider
// data_class='private' + masked → hosting ∈ {eu, local} + valid basis; non_eu rejected
// data_class='private' + unmasked → hosting='local' only, or blocked

import type { LlmProvider, LlmHosting } from "../providers/llm/types";
import { getLlmProvider } from "../providers";
import { StubLlmProvider } from "../providers/llm/stub";
import type { BasisResult } from "./basis-gate";

export type RouteDecision = {
  provider: LlmProvider;
  reason: string;
  hosting: LlmHosting;
  refused: boolean;
};

export type RouteParams = {
  dataClass: "public" | "private";
  masked: boolean;
  basisResult: BasisResult;
};

// Providers allowed for private data (must be eu or local)
const PRIVATE_ALLOWED_HOSTING: LlmHosting[] = ["eu", "local"];

export function routeProvider(params: RouteParams): RouteDecision {
  const provider = getLlmProvider();

  // Public data → any provider
  if (params.dataClass === "public") {
    return {
      provider,
      reason: "public data → any provider",
      hosting: provider.hosting,
      refused: false,
    };
  }

  // Private data from here on
  if (!params.masked) {
    // Unmasked private → local only
    if (provider.hosting !== "local") {
      return {
        provider: getLocalFallback(),
        reason: "unmasked private data → local-only (selected provider is not local)",
        hosting: "local",
        refused: false,
      };
    }
    return {
      provider,
      reason: "unmasked private data → local provider",
      hosting: "local",
      refused: false,
    };
  }

  // Masked private data
  if (!params.basisResult.ok) {
    // No valid basis → route to local or refuse
    if (params.basisResult.fallback === "local") {
      return {
        provider: getLocalFallback(),
        reason: `masked private data → no valid basis, fallback to local: ${params.basisResult.reason}`,
        hosting: "local",
        refused: false,
      };
    }
    // refuse — return stub with reason; orchestrator should check and reject
    return {
      provider: getLocalFallback(),
      reason: `masked private data → refused: ${params.basisResult.reason}`,
      hosting: "local",
      refused: true,
    };
  }

  // Masked private + valid basis → check hosting
  if (!PRIVATE_ALLOWED_HOSTING.includes(provider.hosting)) {
    return {
      provider: getLocalFallback(),
      reason: `masked private data → provider hosting=${provider.hosting} not allowed for private data (requires eu or local)`,
      hosting: "local",
      refused: false,
    };
  }

  return {
    provider,
    reason: `masked private data → ${provider.hosting} provider with valid basis`,
    hosting: provider.hosting,
    refused: false,
  };
}

// Get a local provider (stub for dev, or could be a local-helper endpoint)
let fallbackInstance: StubLlmProvider | null = null;

function getLocalFallback(): LlmProvider {
  const provider = getLlmProvider();
  if (provider.hosting === "local") return provider;

  if (!fallbackInstance) {
    fallbackInstance = new StubLlmProvider();
  }
  return fallbackInstance;
}

// Check if a routing decision is a refusal (orchestrator should reject)
export function isRefusal(decision: RouteDecision): boolean {
  return decision.refused;
}
