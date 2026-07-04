# SPEC-015: Audio Transcription

**Status:** planned (provider adapters implemented, pipeline wired)
**Implements:** D32 (audio transcription), `system-architecture.md` Layer 6
**Depends on:** SPEC-001 (document/chunk), SPEC-005 (pipeline), SPEC-008 (jobs), SPEC-004 (RAG)

## 1. Purpose

Transcribe **Turkish audio** — duruşma (hearing) recordings, client meeting notes, dictated voice memos — into **searchable, citable text** that flows into the document pipeline and RAG. Few incumbents offer this; it turns audio into evidence you can search and cite, while staying KVKK-safe by running locally/self-hosted.

## 2. Scope

- **In scope:** audio intake, transcription via a voice provider adapter, speaker/segment timestamps, normalization into the document/chunk model, search/citation, jobs.
- **Out of scope:** real-time/live transcription (future), diarization quality tuning, the RAG flow itself (SPEC-004).

## 3. Decision — voice provider adapter

Audio transcription uses the same **adapter pattern** as the LLM and OCR providers, behind a centralized registry at `apps/api/src/modules/providers/`.

```ts
interface VoiceProvider {
  id: string;
  hosting: 'eu' | 'non_eu' | 'local';
  modelId: string;
  transcribe(audio: Uint8Array, opts?: { language?: string; wordTimestamps?: boolean }): Promise<{
    segments: { start: number; end: number; text: string; confidence?: number }[];
    language: string;
    durationSec: number;
    modelId: string;
  }>;
}
```

**Implemented providers:**

| Provider | `id` | `hosting` | SDK / API | Default model |
|----------|------|-----------|-----------|---------------|
| `OpenRouterVoiceProvider` | `openrouter-voice` | `non_eu` | OpenAI-compatible (OpenRouter) | `mistralai/voxtral-small-24b-2507` |
| `StubVoiceProvider` | `stub-voice` | `local` | — (dev/test) | — |

Selection is env-based: `VOICE_PROVIDER=stub|openrouter` (default: `stub`), `OPENROUTER_API_KEY`, `VOICE_MODEL`. Falls back to stub with a warning if the API key is missing.

The OpenRouter voice provider sends audio as base64 `input_audio` in a chat completion to the **Voxtral** model (Mistral's speech-to-text model). It parses timestamped segments if the model returns them (`[00:00.000 --> 00:05.200] text` format), otherwise wraps the full text as a single segment.

**Original spec default (deferred):** **OpenAI Whisper (open, MIT), self-hosted/local** — not a cloud transcription API by default. Audio recordings are highly sensitive personal data; running Whisper on our EU/TR stack (or the native helper for local-only) keeps audio in-house. A hosted EU transcription endpoint is an opt-in alternative gated by the SPEC-001 processing/transfer-basis model under the same ADR-005 region rules. The `WhisperProvider` interface and `StubWhisperProvider` are implemented in `apps/api/src/modules/transcription/whisper.ts` for this path; production would shell out to `whisper` CLI or use `whisper.cpp` bindings.

- Model size by need: `base`/`small` for speed, `medium`/`large-v3` for accuracy on Turkish (benchmark via the eval harness). Whisper is multilingual; Turkish is supported (no separate `tr` model).

> **KVKK note:** The OpenRouter/Voxtral path is `hosting='non_eu'` and is therefore **rejected for private audio** by the routing rules (ADR-005). It is suitable for public audio or dev/testing only. Production private audio transcription must use self-hosted Whisper (`hosting='local'`) or an EU-hosted endpoint.

## 4. Pipeline (a job kind: `transcribe`)

```
upload audio (presigned S3) → transcribe (voice provider, worker/GPU) → segments[{start,end,text,confidence}]
       → normalize → store as a `document` (source_kind='generated', mime=audio-derived)
       → chunk (by segment/time + token budget) → embed → index
```
- Each chunk keeps its **timestamp range** (so a citation can deep-link to the audio position, analogous to page anchoring in SPEC-010).
- Low-confidence segments are flagged (`low_confidence`, SPEC-005 §4b) and surfaced for review.
- Idempotent, retryable, audited (SPEC-008).

## 5. Data model (additions)

- A transcription is a `document` with `source_kind='generated'` linked to the source audio blob; `document_chunk` rows carry `audio_start_sec`/`audio_end_sec` (add these nullable columns to SPEC-001 `document_chunk`).
- The original audio blob is stored encrypted (S3 + envelope) under RLS; retention/deletion per SPEC-001.

## 6. Validation rules & invariants

1. Audio + transcript are tenant-scoped (RLS) and encrypted at rest.
2. Default transcription is local/self-hosted; a hosted endpoint requires a valid processing/transfer basis + acceptable region (ADR-005).
3. Transcript chunks are searchable + citable with timestamp anchors; low-confidence segments are flagged.
4. Transcription runs as an idempotent, audited job.

## 7. Acceptance criteria (testable)

1. A Turkish audio file transcribes to timestamped segments and becomes a searchable `document`.
2. A citation to a transcript chunk deep-links to the correct audio timestamp.
3. Default path uses self-hosted Whisper (`hosting='local'`); no audio leaves the tenant boundary without a valid recorded external-processing basis. The OpenRouter/Voxtral provider (`hosting='non_eu'`) is suitable for dev/testing only — rejected for private audio by ADR-005 routing rules.
4. A low-confidence segment is flagged for review.
5. Re-running a failed transcription job resumes/retries without duplicate documents.

## 8. Open questions

- Whisper model size vs Turkish accuracy/latency/GPU cost — benchmark on real duruşma audio (eval harness).
- Speaker diarization (who said what) — include now or later?
- Hearing-recording legality/consent (recording in court) — surface a consent/usage notice; legal input needed.
- Live/streaming transcription — deferred.
