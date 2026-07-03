// SPEC-015 §4 — Timestamp-aware audio chunking
// Chunks by Whisper segment boundaries + token budget, preserving
// audio_start_sec / audio_end_sec for citation deep-linking.

import type { WhisperSegment } from "./whisper";

export type AudioChunk = {
  chunkIndex: number;
  text: string;
  tokenCount: number;
  audioStartSec: number;
  audioEndSec: number;
  lowConfidence: boolean;
};

const TARGET_TOKENS = 512;
const MIN_CHUNK_TOKENS = 64;
const OVERLAP_TOKENS = 64;

// Rough token estimate: ~1 token per 4 chars for Turkish
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function chunkAudioSegments(
  segments: WhisperSegment[],
  opts?: { targetTokens?: number; overlapTokens?: number },
): AudioChunk[] {
  const target = opts?.targetTokens ?? TARGET_TOKENS;
  const overlap = opts?.overlapTokens ?? OVERLAP_TOKENS;

  if (segments.length === 0) return [];

  const chunks: AudioChunk[] = [];
  let currentText = "";
  let currentStart = segments[0].start;
  let currentEnd = segments[0].end;
  let currentLowConf = false;
  let chunkIdx = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const segTokens = estimateTokens(seg.text);

    // If a single segment exceeds target, hard-split by sentences
    if (segTokens > target) {
      // Flush any accumulated content first
      if (currentText.trim()) {
        chunks.push({
          chunkIndex: chunkIdx++,
          text: currentText.trim(),
          tokenCount: estimateTokens(currentText),
          audioStartSec: currentStart,
          audioEndSec: currentEnd,
          lowConfidence: currentLowConf,
        });
        currentText = "";
        currentLowConf = false;
      }

      const sentenceChunks = splitBySentences(seg.text, target);
      for (let j = 0; j < sentenceChunks.length; j++) {
        const sc = sentenceChunks[j];
        const segDuration = seg.end - seg.start;
        const scStart = seg.start + (j / sentenceChunks.length) * segDuration;
        const scEnd = seg.start + ((j + 1) / sentenceChunks.length) * segDuration;
        chunks.push({
          chunkIndex: chunkIdx++,
          text: sc.trim(),
          tokenCount: estimateTokens(sc),
          audioStartSec: Number(scStart.toFixed(3)),
          audioEndSec: Number(scEnd.toFixed(3)),
          lowConfidence: isSegLowConfidence(seg),
        });
      }
      currentStart = seg.end;
      currentEnd = seg.end;
      continue;
    }

    const candidateText = currentText ? `${currentText} ${seg.text}` : seg.text;
    const candidateTokens = estimateTokens(candidateText);

    // If adding this segment exceeds target and we have content, flush current chunk
    if (candidateTokens > target && currentText) {
      chunks.push({
        chunkIndex: chunkIdx++,
        text: currentText.trim(),
        tokenCount: estimateTokens(currentText),
        audioStartSec: currentStart,
        audioEndSec: currentEnd,
        lowConfidence: currentLowConf,
      });

      // Start new chunk with overlap from previous segments
      const overlapText = getOverlapSuffix(currentText, overlap);
      currentText = overlapText ? `${overlapText} ${seg.text}` : seg.text;
      currentStart = seg.start;
      currentEnd = seg.end;
      currentLowConf = isSegLowConfidence(seg);
    } else {
      // Accumulate segment
      currentText = candidateText;
      currentEnd = seg.end;
      if (isSegLowConfidence(seg)) {
        currentLowConf = true;
      }
    }
  }

  // Flush remaining
  if (currentText.trim()) {
    // Merge tiny last chunk into previous
    if (estimateTokens(currentText) < MIN_CHUNK_TOKENS && chunks.length > 0) {
      const last = chunks[chunks.length - 1];
      last.text = `${last.text} ${currentText}`.trim();
      last.tokenCount = estimateTokens(last.text);
      last.audioEndSec = currentEnd;
      last.lowConfidence = last.lowConfidence || currentLowConf;
    } else {
      chunks.push({
        chunkIndex: chunkIdx++,
        text: currentText.trim(),
        tokenCount: estimateTokens(currentText),
        audioStartSec: currentStart,
        audioEndSec: currentEnd,
        lowConfidence: currentLowConf,
      });
    }
  }

  return chunks;
}

function isSegLowConfidence(seg: WhisperSegment): boolean {
  return seg.confidence !== undefined && seg.confidence < 0.7;
}

function getOverlapSuffix(text: string, overlapTokens: number): string {
  const words = text.split(/\s+/);
  const overlapChars = overlapTokens * 4;
  let result = "";
  for (let i = words.length - 1; i >= 0; i--) {
    const candidate = `${words[i]} ${result}`.trim();
    if (candidate.length > overlapChars) break;
    result = candidate;
  }
  return result;
}

function splitBySentences(text: string, targetTokens: number): string[] {
  // Turkish sentence boundaries: . ! ? followed by space/uppercase
  const sentences: string[] = [];
  const regex = /([.!?]+)\s+/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(text);
  while (match !== null) {
    const sentenceEnd = match.index + match[1].length;
    const sentence = text.slice(lastIndex, sentenceEnd).trim();
    if (sentence) {
      if (estimateTokens(sentence) > targetTokens) {
        // Hard split by words
        const words = sentence.split(/\s+/);
        let current = "";
        for (const word of words) {
          const candidate = current ? `${current} ${word}` : word;
          if (estimateTokens(candidate) > targetTokens && current) {
            sentences.push(current);
            current = word;
          } else {
            current = candidate;
          }
        }
        if (current.trim()) sentences.push(current);
      } else {
        sentences.push(sentence);
      }
    }
    lastIndex = sentenceEnd;
    match = regex.exec(text);
  }
  // Remaining text
  const remaining = text.slice(lastIndex).trim();
  if (remaining) sentences.push(remaining);
  return sentences;
}
