// SPEC-004 §8–9 — Citation + claim verification
// The model never emits citation strings — it returns claims + chunk references.
// The server formats citations and verifies each one against the retrieved chunks.

import type { AiVerification } from "@hukukai/domain";
import type { RetrievedChunk } from "./retrieval";

export type CitationInput = {
  documentId: string;
  chunkId?: string;
  page?: number;
  snippet?: string;
};

export type VerifiedCitation = CitationInput & {
  verification: AiVerification;
  reason?: string;
};

export type ClaimInput = {
  claimText: string;
  citedChunkIds: string[];
};

export type VerifiedClaim = {
  claimText: string;
  verification: AiVerification;
  reason?: string;
};

// --- Citation verification ---

// Check: document exists in tenant? page ≤ page_count? snippet fuzzy-matches chunk (≥0.70)?
export function verifyCitation(
  citation: CitationInput,
  chunks: RetrievedChunk[],
  documentPageCounts: Map<string, number>,
): VerifiedCitation {
  // Check chunk exists in retrieved set
  const chunk = chunks.find((c) => c.chunkId === citation.chunkId);
  if (!chunk) {
    return {
      ...citation,
      verification: "rejected",
      reason: "cited chunk not in retrieved set",
    };
  }

  // Check document matches
  if (chunk.documentId !== citation.documentId) {
    return {
      ...citation,
      verification: "rejected",
      reason: "documentId mismatch between citation and chunk",
    };
  }

  // Check page bounds
  if (citation.page !== undefined && citation.page !== null) {
    const pageCount = documentPageCounts.get(citation.documentId);
    if (pageCount !== undefined && citation.page > pageCount) {
      return {
        ...citation,
        verification: "rejected",
        reason: `page ${citation.page} exceeds document page_count ${pageCount}`,
      };
    }
  }

  // Check snippet fuzzy-match (Jaccard similarity on token sets)
  if (citation.snippet && chunk.text) {
    const similarity = tokenJaccard(citation.snippet, chunk.text);
    if (similarity < 0.70) {
      return {
        ...citation,
        verification: "warning",
        reason: `snippet similarity ${similarity.toFixed(2)} below threshold 0.70`,
      };
    }
  }

  return {
    ...citation,
    verification: "verified",
  };
}

// --- Claim verification ---

// Each claim must be supported by cited chunk (semantic overlap) + numbers/dates exact-match
export function verifyClaims(
  claims: ClaimInput[],
  chunks: RetrievedChunk[],
): VerifiedClaim[] {
  return claims.map((claim) => {
    if (claim.citedChunkIds.length === 0) {
      return {
        claimText: claim.claimText,
        verification: "rejected",
        reason: "no citations for claim",
      };
    }

    const citedChunks = chunks.filter((c) => claim.citedChunkIds.includes(c.chunkId));
    if (citedChunks.length === 0) {
      return {
        claimText: claim.claimText,
        verification: "rejected",
        reason: "cited chunks not in retrieved set",
      };
    }

    // Check semantic overlap between claim and cited chunks
    const maxOverlap = Math.max(
      ...citedChunks.map((c) => tokenJaccard(claim.claimText, c.text)),
    );

    if (maxOverlap < 0.15) {
      return {
        claimText: claim.claimText,
        verification: "warning",
        reason: `low overlap (${maxOverlap.toFixed(2)}) with cited chunks`,
      };
    }

    // Check numbers/dates in claim appear in cited chunks
    const claimNumbers = extractNumbers(claim.claimText);
    if (claimNumbers.length > 0) {
      const chunkText = citedChunks.map((c) => c.text).join(" ");
      const chunkNumbers = new Set(extractNumbers(chunkText));
      const missingNumbers = claimNumbers.filter((n) => !chunkNumbers.has(n));
      if (missingNumbers.length > 0) {
        return {
          claimText: claim.claimText,
          verification: "warning",
          reason: `numbers not found in cited source: ${missingNumbers.join(", ")}`,
        };
      }
    }

    // Check dates in claim appear in cited chunks
    const claimDates = extractDates(claim.claimText);
    if (claimDates.length > 0) {
      const chunkText = citedChunks.map((c) => c.text).join(" ");
      const missingDates = claimDates.filter((d) => !chunkText.includes(d));
      if (missingDates.length > 0) {
        return {
          claimText: claim.claimText,
          verification: "warning",
          reason: `dates not found in cited source: ${missingDates.join(", ")}`,
        };
      }
    }

    return {
      claimText: claim.claimText,
      verification: "verified",
    };
  });
}

// --- Answer contract ---

export type AnswerContractResult = {
  status: "answered" | "rejected";
  confidence: number;
  verification: AiVerification;
  notice?: string;
};

// confidence > 0.75 → answer; 0.50–0.75 → answer with warning; ≤0.50 → reject
// zero verified citations → reject
export function evaluateAnswerContract(
  citations: VerifiedCitation[],
  claims: VerifiedClaim[],
): AnswerContractResult {
  const verifiedCitations = citations.filter((c) => c.verification === "verified");
  const verifiedClaims = claims.filter((c) => c.verification === "verified");
  const warningClaims = claims.filter((c) => c.verification === "warning");

  // Zero verified citations → reject
  if (verifiedCitations.length === 0) {
    return {
      status: "rejected",
      confidence: 0,
      verification: "rejected",
      notice: "Atıfsız yanıt reddedildi — özel dosya bağlamında sıfır atıflı yanıt gösterilmez.",
    };
  }

  // Confidence = weighted combination of citation and claim verification
  const citationRatio = verifiedCitations.length / Math.max(citations.length, 1);
  const claimRatio = verifiedClaims.length / Math.max(claims.length, 1);
  const confidence = citationRatio * 0.4 + claimRatio * 0.6;

  if (confidence <= 0.50) {
    return {
      status: "rejected",
      confidence,
      verification: "rejected",
      notice: "Düşük güven — yanıt reddedildi.",
    };
  }

  if (confidence <= 0.75 || warningClaims.length > 0) {
    return {
      status: "answered",
      confidence,
      verification: "warning",
      notice: "Düşük-orta güven — bazı iddialar uyarılı.",
    };
  }

  return {
    status: "answered",
    confidence,
    verification: "verified",
  };
}

// --- Utilities ---

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2),
  );
}

// Weighted Jaccard similarity — gives more weight to longer tokens (content words)
// and includes bigram overlap for better word-order sensitivity in legal text.
function tokenJaccard(a: string, b: string): number {
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;

  // Unigram Jaccard
  const intersection = new Set([...setA].filter((x) => setB.has(x)));
  const union = new Set([...setA, ...setB]);
  const unigramScore = intersection.size / union.size;

  // Bigram overlap — captures word order which unigram Jaccard misses
  const bigramsA = bigrams(a);
  const bigramsB = bigrams(b);
  let bigramOverlap = 0;
  if (bigramsA.length > 0 && bigramsB.length > 0) {
    const bigramSetB = new Set(bigramsB);
    const bigramInter = bigramsA.filter((bg) => bigramSetB.has(bg)).length;
    bigramOverlap = bigramInter / Math.max(bigramsA.length, bigramsB.length);
  }

  // Weighted combination: 70% unigram, 30% bigram
  return unigramScore * 0.7 + bigramOverlap * 0.3;
}

function bigrams(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 2);
  if (tokens.length < 2) return [];
  const result: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    result.push(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return result;
}

function extractNumbers(text: string): string[] {
  // Remove dates first, then match standalone numbers
  const withoutDates = text
    .replace(/\d{1,2}[./]\d{1,2}[./]\d{4}/g, "")
    .replace(/\d{4}-\d{2}-\d{2}/g, "");
  // Match Turkish number formats: 10.000,00 or 10,000.00 or plain integers
  // Turkish uses . for thousands and , for decimals
  const matches = withoutDates.match(/\b\d{1,3}(?:\.\d{3})*(?:,\d+)?\b|\b\d+\b/g);
  if (!matches) return [];
  // Normalize: parse to number and return string representation for comparison
  return matches.map(normalizeTurkishNumber);
}

// Normalize Turkish number format to a canonical numeric string
// "10.000,00" → "10000.00", "10,000.00" → "10000.00", "100" → "100"
function normalizeTurkishNumber(s: string): string {
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  if (hasComma && hasDot) {
    // Determine which is thousands separator and which is decimal
    const lastComma = s.lastIndexOf(",");
    const lastDot = s.lastIndexOf(".");
    if (lastComma > lastDot) {
      // Turkish format: 10.000,00 → 10000.00
      return s.replace(/\./g, "").replace(",", ".");
    }
    // English format: 10,000.00 → 10000.00
    return s.replace(/,/g, "");
  }
  if (hasComma) {
    // Comma as decimal separator: 100,50 → 100.50
    return s.replace(",", ".");
  }
  // No decimal separator, dots are thousands: 10.000 → 10000
  if (hasDot) {
    // Check if it's a date-like pattern (already removed above, but just in case)
    const parts = s.split(".");
    if (parts.length > 1 && parts.every((p) => p.length <= 3)) {
      return s.replace(/\./g, "");
    }
  }
  return s;
}

function extractDates(text: string): string[] {
  // Match Turkish dates: DD.MM.YYYY or DD/MM/YYYY or YYYY-MM-DD
  const matches = text.match(/\d{1,2}[./]\d{1,2}[./]\d{4}|\d{4}-\d{2}-\d{2}/g);
  return matches ?? [];
}
