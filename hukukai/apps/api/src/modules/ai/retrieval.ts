// SPEC-004 §5 — Retrieval pipeline
// Query transform → hybrid retrieve (FTS + vector) → RRF fusion → rerank → top-k

import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { withTenantContext, type Tx } from "../../db";
import { schema } from "../../db";
import { getEmbeddingProvider, vectorToPg } from "../documents/embedding";
import { getRerankerProvider, type RerankCandidate, type RerankedChunk } from "./reranker";

export type RetrievedChunk = {
  chunkId: string;
  documentId: string;
  page?: number;
  text: string;
  source: "tenant" | "public";
  rerankScore: number;
};

const DEFAULT_CANDIDATES = 50;
const DEFAULT_MAX_CHUNKS = 5;
const RRF_K = 60;

// --- 1. Query transformation ---

// Turkish-aware query expansion: lowercase, strip stopwords, simple lemma hints
const TURKISH_STOPWORDS = new Set([
  "ve", "ile", "için", "gibi", "kadar", "olarak", "bir", "bu", "şu", "o",
  "the", "is", "at", "of", "on", "in", "a", "an",
]);

export function queryTransform(query: string): string[] {
  const normalized = query
    .toLowerCase()
    .trim()
    .replace(/[^\w\sçğıöşüâîûÇĞIİÖŞÜÂÎÛ]/g, " ")
    .replace(/\s+/g, " ");

  const tokens = normalized.split(" ").filter((t) => t.length > 2 && !TURKISH_STOPWORDS.has(t));

  if (tokens.length === 0) return [normalized];

  // Primary query + a broader variant without stopwords removed
  const queries = [tokens.join(" ")];
  if (tokens.length > 3) {
    queries.push(tokens.slice(0, 3).join(" "));
  }

  return queries;
}

// --- 2. Hybrid retrieve (FTS + vector) ---

type RawChunk = {
  chunkId: string;
  documentId: string;
  page: number | null;
  text: string;
  source: "tenant" | "public";
  rank: number;
};

async function ftsRetrieve(
  tx: Tx,
  matterId: string | undefined,
  query: string,
  limit: number,
): Promise<RawChunk[]> {
  const conditions = [
    eq(schema.documentChunk.tenantId, sql`current_setting('app.current_tenant')::uuid`),
    sql`${schema.documentChunk.tsv} @@ plainto_tsquery('turkish', ${query})`,
    isNull(schema.document.deletedAt),
  ];

  if (matterId) {
    conditions.push(eq(schema.document.matterId, matterId));
  }

  const rows = await tx
    .select({
      chunkId: schema.documentChunk.id,
      documentId: schema.documentChunk.documentId,
      page: schema.documentChunk.page,
      text: schema.documentChunk.text,
      rank: sql<number>`ts_rank(${schema.documentChunk.tsv}, plainto_tsquery('turkish', ${query}))`,
    })
    .from(schema.documentChunk)
    .innerJoin(
      schema.document,
      eq(schema.documentChunk.documentId, schema.document.id),
    )
    .where(and(...conditions))
    .orderBy(desc(sql`ts_rank`))
    .limit(limit);

  return rows.map((r, i) => ({
    chunkId: r.chunkId,
    documentId: r.documentId,
    page: r.page,
    text: r.text,
    source: "tenant" as const,
    rank: i,
  }));
}

async function vectorRetrieve(
  tx: Tx,
  matterId: string | undefined,
  query: string,
  limit: number,
): Promise<RawChunk[]> {
  const provider = getEmbeddingProvider();
  const embeddings = await provider.embed([query]);
  const queryVec = vectorToPg(embeddings[0]);

  const conditions = [
    eq(schema.documentChunk.tenantId, sql`current_setting('app.current_tenant')::uuid`),
    sql`${schema.documentChunk.embedding} is not null`,
    isNull(schema.document.deletedAt),
  ];

  if (matterId) {
    conditions.push(eq(schema.document.matterId, matterId));
  }

  const rows = await tx
    .select({
      chunkId: schema.documentChunk.id,
      documentId: schema.documentChunk.documentId,
      page: schema.documentChunk.page,
      text: schema.documentChunk.text,
      distance: sql<number>`${schema.documentChunk.embedding} <=> ${sql.raw(queryVec)}`,
    })
    .from(schema.documentChunk)
    .innerJoin(
      schema.document,
      eq(schema.documentChunk.documentId, schema.document.id),
    )
    .where(and(...conditions))
    .orderBy(sql`${schema.documentChunk.embedding} <=> ${sql.raw(queryVec)}`)
    .limit(limit);

  return rows.map((r, i) => ({
    chunkId: r.chunkId,
    documentId: r.documentId,
    page: r.page,
    text: r.text,
    source: "tenant" as const,
    rank: i,
  }));
}

// --- 2b. Public retrieval (pinned precedents) ---

async function ftsRetrievePublic(
  tx: Tx,
  query: string,
  limit: number,
): Promise<RawChunk[]> {
  // Search tenant's pinned precedents (public legal sources)
  // These are public data — no RLS tenant filter on the content, but pinned_precedent is tenant-scoped
  const conditions = [
    eq(schema.pinnedPrecedent.tenantId, sql`current_setting('app.current_tenant')::uuid`),
    isNull(schema.pinnedPrecedent.deletedAt),
    sql`to_tsvector('turkish', ${schema.pinnedPrecedent.snippet}) @@ plainto_tsquery('turkish', ${query})`,
  ];

  const rows = await tx
    .select({
      id: schema.pinnedPrecedent.id,
      snippet: schema.pinnedPrecedent.snippet,
      decisionId: schema.pinnedPrecedent.decisionId,
      rank: sql<number>`ts_rank(to_tsvector('turkish', ${schema.pinnedPrecedent.snippet}), plainto_tsquery('turkish', ${query}))`,
    })
    .from(schema.pinnedPrecedent)
    .where(and(...conditions))
    .orderBy(desc(sql`ts_rank`))
    .limit(limit);

  return rows.map((r, i) => ({
    chunkId: `public_${r.id}`,
    documentId: r.decisionId,
    page: null,
    text: r.snippet,
    source: "public" as const,
    rank: i,
  }));
}

// --- 3. Reciprocal Rank Fusion (RRF) ---

export function rrfFuse(
  ftsResults: RawChunk[],
  vectorResults: RawChunk[],
  k: number = RRF_K,
): RerankCandidate[] {
  const scoreMap = new Map<string, { chunk: RawChunk; score: number }>();

  for (const r of ftsResults) {
    const existing = scoreMap.get(r.chunkId);
    const score = 1 / (k + r.rank + 1);
    if (existing) {
      existing.score += score;
    } else {
      scoreMap.set(r.chunkId, { chunk: r, score });
    }
  }

  for (const r of vectorResults) {
    const existing = scoreMap.get(r.chunkId);
    const score = 1 / (k + r.rank + 1);
    if (existing) {
      existing.score += score;
    } else {
      scoreMap.set(r.chunkId, { chunk: r, score });
    }
  }

  const fused = Array.from(scoreMap.entries()).map(([_, { chunk, score }]) => ({
    chunkId: chunk.chunkId,
    documentId: chunk.documentId,
    page: chunk.page ?? undefined,
    text: chunk.text,
    source: chunk.source,
    rrfScore: score,
  }));

  return fused.sort((a, b) => b.rrfScore - a.rrfScore);
}

// --- 4. Rerank ---

async function rerank(
  query: string,
  candidates: RerankCandidate[],
  maxChunks: number,
): Promise<RerankedChunk[]> {
  const reranker = getRerankerProvider();
  const reranked = await reranker.rerank(query, candidates);
  return reranked.slice(0, maxChunks);
}

// --- Public API ---

export async function retrieve(
  tenantId: string,
  matterId: string | undefined,
  query: string,
  maxChunks: number = DEFAULT_MAX_CHUNKS,
): Promise<RetrievedChunk[]> {
  const queries = queryTransform(query);
  const primaryQuery = queries[0];

  return withTenantContext(tenantId, async (tx) => {
    const [ftsResults, vectorResults, publicResults] = await Promise.all([
      ftsRetrieve(tx, matterId, primaryQuery, DEFAULT_CANDIDATES),
      vectorRetrieve(tx, matterId, primaryQuery, DEFAULT_CANDIDATES),
      ftsRetrievePublic(tx, primaryQuery, DEFAULT_CANDIDATES),
    ]);

    // Fuse tenant + public results together via RRF
    const fused = rrfFuse(ftsResults, vectorResults);
    // Merge public results into fused candidates
    for (const pub of publicResults) {
      const existing = fused.find((f) => f.chunkId === pub.chunkId);
      if (!existing) {
        fused.push({
          chunkId: pub.chunkId,
          documentId: pub.documentId,
          page: pub.page ?? undefined,
          text: pub.text,
          source: pub.source,
          rrfScore: 1 / (RRF_K + pub.rank + 1),
        });
      }
    }
    fused.sort((a, b) => b.rrfScore - a.rrfScore);

    if (fused.length === 0) return [];

    const reranked = await rerank(primaryQuery, fused, maxChunks);

    return reranked.map((r) => ({
      chunkId: r.chunkId,
      documentId: r.documentId,
      page: r.page,
      text: r.text,
      source: r.source,
      rerankScore: r.rerankScore,
    }));
  });
}
