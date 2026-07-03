// SPEC-005 §6 — Turkish legal chunking
// Split on legal structure first (Madde / Bölüm / Fıkra / Bend markers),
// then by token budget (target ~512 tokens, overlap ~64), never mid-sentence.
// Preserve page per chunk for citations. Keep chunk_index stable/ordered.

export type Chunk = {
  chunkIndex: number;
  page: number | undefined;
  text: string;
  tokenCount: number;
};

const TARGET_TOKENS = 512;
const OVERLAP_TOKENS = 64;
const MIN_CHUNK_TOKENS = 32;

// Turkish legal structure markers (case-insensitive)
const STRUCTURE_MARKERS = [
  // Bölüm / Kısım
  /^(?:bölüm|kısım)\s+(?:\d+[ivxlcdm]+|[ivxlcdm]+|\d+)\b/i,
  // Madde
  /^(?:madde|maddesi)\s+\d+/i,
  // Fıkra
  /^(?:fıkra|fıkrası)\s+\d+/i,
  // Bend
  /^(?:bend|bendi)\s+[a-zçşğüöı]/i,
  // Section headers in documents (GENEL HÜKÜMLER, ÖZEL HÜKÜMLER, etc.)
  /^(?:birinci|ikinci|üçüncü|dördüncü|beşinci|altıncı|yedinci|sekizinci|dokuzuncu|onuncu)\s+(?:bölüm|kısım)/i,
];

// Rough token estimation: ~1.3 tokens per word for Turkish
function estimateTokens(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return Math.ceil(words.length * 1.3);
}

function isStructureMarker(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return STRUCTURE_MARKERS.some((regex) => regex.test(trimmed));
}

// Split text into structure-aware segments
function splitByStructure(text: string): string[] {
  const lines = text.split("\n");
  const segments: string[] = [];
  let current: string[] = [];

  for (const line of lines) {
    if (isStructureMarker(line) && current.length > 0) {
      segments.push(current.join("\n"));
      current = [line];
    } else {
      current.push(line);
    }
  }

  if (current.length > 0) {
    segments.push(current.join("\n"));
  }

  return segments;
}

// Split a segment by sentences if it exceeds token budget
function splitBySentences(text: string, maxTokens: number): string[] {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (estimateTokens(candidate) > maxTokens && current) {
      chunks.push(current);
      current = sentence;
    } else {
      current = candidate;
    }
  }

  if (current.trim()) {
    chunks.push(current);
  }

  return chunks;
}

// Add overlap by prepending the last N tokens of the previous chunk
function addOverlap(chunks: string[], overlapTokens: number): string[] {
  if (overlapTokens <= 0 || chunks.length <= 1) return chunks;

  const result: string[] = [chunks[0]];
  for (let i = 1; i < chunks.length; i++) {
    const prevWords = chunks[i - 1].trim().split(/\s+/).filter(Boolean);
    const overlapWordCount = Math.ceil(overlapTokens / 1.3);
    const overlapWords = prevWords.slice(-overlapWordCount);
    result.push(`${overlapWords.join(" ")} ${chunks[i]}`);
  }
  return result;
}

// Extract page number from a page marker (if present in text)
// Page markers are expected as \x0c (form feed) or [Page N] annotations
function extractPageNumber(text: string, fallbackPage?: number): number | undefined {
  // Check for [Page N] annotation
  const pageMatch = text.match(/\[Page\s+(\d+)\]/i);
  if (pageMatch) return Number(pageMatch[1]);

  // Check for form feed count (each form feed char is a page break)
  const formFeed = String.fromCharCode(12); // \x0c
  const formFeeds = (text.match(new RegExp(formFeed, "g")) ?? []).length;
  if (formFeeds > 0) return formFeeds + 1;

  return fallbackPage;
}

export function chunkText(
  text: string,
  opts?: {
    targetTokens?: number;
    overlapTokens?: number;
    page?: number;
  },
): Chunk[] {
  const target = opts?.targetTokens ?? TARGET_TOKENS;
  const overlap = opts?.overlapTokens ?? OVERLAP_TOKENS;
  const fallbackPage = opts?.page;

  const normalized = text.trim();
  if (!normalized) return [];

  // Stage 1: Split by legal structure markers
  const structureSegments = splitByStructure(normalized);

  // Stage 2: Split each segment by token budget (sentence-aware)
  const rawChunks: string[] = [];
  for (const segment of structureSegments) {
    const segmentTokens = estimateTokens(segment);
    if (segmentTokens <= target) {
      rawChunks.push(segment);
    } else {
      const sentenceChunks = splitBySentences(segment, target);
      for (const sc of sentenceChunks) {
        const scTokens = estimateTokens(sc);
        if (scTokens > target) {
          // Hard split if a single sentence exceeds budget
          const words = sc.split(/\s+/);
          let current = "";
          for (const word of words) {
            const candidate = current ? `${current} ${word}` : word;
            if (estimateTokens(candidate) > target && current) {
              rawChunks.push(current);
              current = word;
            } else {
              current = candidate;
            }
          }
          if (current.trim()) rawChunks.push(current);
        } else {
          rawChunks.push(sc);
        }
      }
    }
  }

  // Stage 3: Merge tiny chunks (< MIN_CHUNK_TOKENS) with neighbors
  // But never merge across structure boundaries (a chunk starting with a
  // structure marker starts a new logical section)
  const merged: string[] = [];
  for (const chunk of rawChunks) {
    const startsWithMarker = isStructureMarker(chunk.split("\n")[0] ?? "");
    const lastMerged = merged[merged.length - 1];
    const lastIsTiny = lastMerged && estimateTokens(lastMerged) < MIN_CHUNK_TOKENS;
    const currentIsTiny = estimateTokens(chunk) < MIN_CHUNK_TOKENS;

    if (startsWithMarker) {
      // Structure boundary — always start a new chunk
      merged.push(chunk);
    } else if (lastIsTiny) {
      // Previous chunk was tiny — merge current into it
      merged[merged.length - 1] = `${lastMerged}\n${chunk}`;
    } else if (currentIsTiny && merged.length > 0) {
      // Current is tiny — merge into previous
      merged[merged.length - 1] = `${merged[merged.length - 1]}\n${chunk}`;
    } else {
      merged.push(chunk);
    }
  }

  // Stage 4: Add overlap
  const overlapped = addOverlap(merged, overlap);

  // Stage 5: Build Chunk objects with page + token count
  const chunks: Chunk[] = [];
  for (let i = 0; i < overlapped.length; i++) {
    const chunkText = overlapped[i].trim();
    if (!chunkText) continue;

    const page = extractPageNumber(chunkText, fallbackPage);
    chunks.push({
      chunkIndex: i,
      page,
      text: chunkText,
      tokenCount: estimateTokens(chunkText),
    });
  }

  return chunks;
}
