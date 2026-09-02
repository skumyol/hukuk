// SPEC-004 §7 — LLM prompt assembly
// Extracted from orchestrator for testability and separation of concerns.

import type { RetrievedChunk } from "./retrieval";

export function assembleSystemPrompt(dataClass: "public" | "private", masked: boolean): string {
  const base = `Sen bir Türk hukuk asistanısın. Soruları kaynak belgelerden alıntı yaparak cevapla.

Kurallar:
1. Her iddia için en az bir kaynak belirt (documentId + sayfa numarası).
2. Kaynakta olmayan bilgi uydurma.
3. Sayıları ve tarihleri kaynaktan tam olarak al.
4. Cevap formatı: JSON olarak { "claims": [{ "text": "...", "citedChunkIds": ["..."] }] }
5. Eğer yeterli kaynak yoksa, boş claims dizisi döndür.`;

  if (dataClass === "private" && masked) {
    return (
      base +
      "\n\nNot: Özel veriler PII maskelenmiştir. __PII_XXXX___ formatındaki yer tutucuları olduğu gibi kullan."
    );
  }

  return base;
}

export function assembleContext(chunks: RetrievedChunk[]): string {
  return chunks
    .map(
      (c, i) =>
        `[CHUNK_${i + 1}] documentId=${c.documentId} chunkId=${c.chunkId} page=${c.page ?? "?"}\n${c.text}`,
    )
    .join("\n\n");
}
